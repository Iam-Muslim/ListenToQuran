import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../../core/models.dart';
import '../platform/diagnostics.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;

  const ApiException(this.message, {this.statusCode});

  @override
  String toString() => statusCode == null ? message : '$message (HTTP $statusCode)';
}

typedef DiskJsonReader = String? Function(String key);
typedef DiskJsonWriter = Future<void> Function(String key, String rawJson);
typedef DiskJsonClearer = Future<void> Function();

/// Production-grade Network & Catalog System.
/// - Smart `/api/v1/health` catalog freshness check
/// - Exponential backoff retries on transient errors & HTTP 5xx/429
/// - In-flight request deduplication
/// - Persistent offline JSON fallback
class ApiSystem {
  static const String baseUrl = 'https://listen2quraan.pages.dev';
  static const String _kCatalogVersionKey = 'catalog_updated_version';

  final http.Client _client;
  final DiskJsonReader? _readDisk;
  final DiskJsonWriter? _writeDisk;
  final DiskJsonClearer? _clearDiskCache;
  final LogSystem? _log;
  final Duration _baseRetryDelay;

  final Map<String, Map<String, dynamic>> _memCache = {};
  final Map<String, Future<ApiResult<Map<String, dynamic>>>> _inFlight = {};
  final Map<String, (String url, DateTime expiresAt)> _resolvedUrlCache = {};
  final Map<String, Future<String>> _resolveInFlight = {};
  final ValueNotifier<int> catalogVersionListenable = ValueNotifier<int>(0);

  ApiSystem({
    http.Client? client,
    DiskJsonReader? readDisk,
    DiskJsonWriter? writeDisk,
    DiskJsonClearer? clearDiskCache,
    LogSystem? log,
    Duration baseRetryDelay = const Duration(milliseconds: 500),
  })  : _client = client ?? http.Client(),
        _readDisk = readDisk,
        _writeDisk = writeDisk,
        _clearDiskCache = clearDiskCache,
        _log = log,
        _baseRetryDelay = baseRetryDelay;

  /// Checks `/api/v1/health`. Returns true if the remote catalog updated since last sync.
  Future<bool> syncCatalogVersion() async {
    try {
      final res = await _client
          .get(Uri.parse('$baseUrl/api/v1/health'))
          .timeout(const Duration(seconds: 8));
      if (res.statusCode != 200) return false;
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is! Map<String, dynamic>) return false;

      final health = HealthInfo.fromJson(decoded);
      final fingerprint =
          '${health.version}|${health.updated}|${health.totalReciters}|${health.totalSurahs}';
      final prev = _readDisk?.call(_kCatalogVersionKey);
      if (health.updated.isNotEmpty && fingerprint != prev) {
        _log?.info('API', 'Catalog updated ($prev -> $fingerprint); refreshing cache');
        _memCache.clear();
        await _clearDiskCache?.call();
        await _writeDisk?.call(_kCatalogVersionKey, fingerprint);
        catalogVersionListenable.value = catalogVersionListenable.value + 1;
        return true;
      }
      return false;
    } catch (e) {
      _log?.warn('API', 'Health check skipped (offline?): $e');
      return false;
    }
  }

  Future<ApiResult<List<Reciter>>> fetchReciters({
    AppLang lang = AppLang.en,
    bool forceRefresh = false,
  }) async {
    final cacheKey = 'api_reciters_${lang.name}';
    final uri = Uri.parse('$baseUrl/api/v1/reciters?lang=${lang.name}');
    final res = await _getJsonWithResilience(
      cacheKey: cacheKey,
      uri: uri,
      forceRefresh: forceRefresh,
    );
    final raw = res.data['reciters'];
    if (raw is! List) throw const ApiException('Unexpected reciters payload');

    final list = raw
        .whereType<Map<String, dynamic>>()
        .map(Reciter.fromJson)
        .toList(growable: false);
    return ApiResult(data: list, isFromOfflineCache: res.isFromOfflineCache);
  }

  Future<ApiResult<List<SurahAudio>>> fetchReciterSurahs(
    String reciterSlug, {
    AppLang lang = AppLang.en,
    bool forceRefresh = false,
  }) async {
    final cacheKey = 'api_surahs_${reciterSlug}_${lang.name}';
    final uri = Uri.parse('$baseUrl/api/v1/reciters/$reciterSlug?lang=${lang.name}');
    final res = await _getJsonWithResilience(
      cacheKey: cacheKey,
      uri: uri,
      forceRefresh: forceRefresh,
    );
    final raw = res.data['audio_files'];
    if (raw is! List) throw const ApiException('Unexpected audio_files payload');

    final list = raw
        .whereType<Map<String, dynamic>>()
        .map((e) => SurahAudio.fromJson(e, baseUrl: baseUrl, reciterSlug: reciterSlug))
        .toList(growable: false);
    // Zero idle background network requests when browsing a reciter.
    return ApiResult(data: list, isFromOfflineCache: res.isFromOfflineCache);
  }

  Future<ApiResult<List<SurahInfo>>> fetchAllSuwar({bool forceRefresh = false}) async {
    const cacheKey = 'api_all_suwar';
    final uri = Uri.parse('$baseUrl/api/v1/suwar');
    final res = await _getJsonWithResilience(
      cacheKey: cacheKey,
      uri: uri,
      forceRefresh: forceRefresh,
    );
    final raw = res.data['suwar'];
    if (raw is! List) throw const ApiException('Unexpected suwar payload');

    final list = raw
        .whereType<Map<String, dynamic>>()
        .map(SurahInfo.fromJson)
        .toList(growable: false);
    return ApiResult(data: list, isFromOfflineCache: res.isFromOfflineCache);
  }

  Future<ApiResult<Map<String, dynamic>>> _getJsonWithResilience({
    required String cacheKey,
    required Uri uri,
    required bool forceRefresh,
  }) {
    if (!forceRefresh) {
      final mem = _memCache[cacheKey];
      if (mem != null) {
        return Future.value(ApiResult(data: mem));
      }
      final cachedRaw = _readDisk?.call(cacheKey);
      if (cachedRaw != null && cachedRaw.isNotEmpty) {
        try {
          final decoded = jsonDecode(cachedRaw);
          if (decoded is Map<String, dynamic>) {
            if (_memCache.length >= 20 && !_memCache.containsKey(cacheKey)) {
              _memCache.remove(_memCache.keys.first);
            }
            _memCache[cacheKey] = decoded;
            return Future.value(ApiResult(data: decoded));
          }
        } catch (_) {}
      }
    }

    final existing = _inFlight[cacheKey];
    if (existing != null) return existing;

    final future = _fetchWithRetryAndFallback(cacheKey: cacheKey, uri: uri);
    _inFlight[cacheKey] = future;
    future.whenComplete(() => _inFlight.remove(cacheKey));
    return future;
  }

  Future<ApiResult<Map<String, dynamic>>> _fetchWithRetryAndFallback({
    required String cacheKey,
    required Uri uri,
  }) async {
    Object? lastError;

    for (int attempt = 0; attempt < 3; attempt++) {
      try {
        final res = await _client.get(uri).timeout(const Duration(seconds: 12));
        if (res.statusCode == 200) {
          final rawText = utf8.decode(res.bodyBytes);
          final decoded = jsonDecode(rawText);
          if (decoded is! Map<String, dynamic>) {
            throw const ApiException('Invalid JSON object');
          }
          _memCache[cacheKey] = decoded;
          await _writeDisk?.call(cacheKey, rawText);
          return ApiResult(data: decoded, isFromOfflineCache: false);
        }

        if (res.statusCode >= 400 && res.statusCode < 500 && res.statusCode != 429) {
          throw ApiException('Request failed', statusCode: res.statusCode);
        }
        lastError = ApiException('Server error', statusCode: res.statusCode);
        _log?.warn('API', 'Transient HTTP ${res.statusCode} on $uri (attempt ${attempt + 1})');
      } on ApiException {
        rethrow;
      } catch (e) {
        lastError = e;
        _log?.warn('API', 'Network error on $uri (attempt ${attempt + 1}): $e');
      }

      if (attempt < 2) {
        await Future<void>.delayed(_baseRetryDelay * (1 << attempt));
      }
    }

    final cachedRaw = _readDisk?.call(cacheKey);
    if (cachedRaw != null && cachedRaw.isNotEmpty) {
      try {
        final decoded = jsonDecode(cachedRaw);
        if (decoded is Map<String, dynamic>) {
          _memCache[cacheKey] = decoded;
          _log?.info('API', 'Served $cacheKey from offline disk cache');
          return ApiResult(data: decoded, isFromOfflineCache: true);
        }
      } catch (_) {}
    }

    _log?.error('API', 'Failed $uri with no offline cache: $lastError');
    throw ApiException('Offline or unreachable: $lastError');
  }

  /// Explicitly follows HTTP 301/302/303/307/308 hops (followRedirects = false)
  /// to capture the true final signed CDN URL (pages.dev -> huggingface.co -> cdn.hf.co).
  /// Caches resolved URLs for 10 minutes and deduplicates concurrent requests.
  Future<String> resolveDirectAudioUrl(String streamUrl) async {
    if (kIsWeb) return streamUrl;
    final now = DateTime.now();
    final cached = _resolvedUrlCache[streamUrl];
    if (cached != null && now.isBefore(cached.$2)) {
      return cached.$1;
    }
    final existing = _resolveInFlight[streamUrl];
    if (existing != null) return existing;

    final future = _followRedirects(streamUrl);
    _resolveInFlight[streamUrl] = future;
    future.whenComplete(() => _resolveInFlight.remove(streamUrl));
    return future;
  }

  Future<String> _followRedirects(String startUrl) async {
    var current = Uri.parse(startUrl);
    try {
      for (int hop = 0; hop < 5; hop++) {
        final req = http.Request('HEAD', current)..followRedirects = false;
        final res = await _client.send(req).timeout(const Duration(seconds: 5));
        await res.stream.drain<void>();
        final isRedirect = res.statusCode == 301 ||
            res.statusCode == 302 ||
            res.statusCode == 303 ||
            res.statusCode == 307 ||
            res.statusCode == 308;
        final loc = res.headers['location'];
        if (isRedirect && loc != null && loc.isNotEmpty) {
          current = current.resolve(loc);
          continue;
        }
        break;
      }
      final resolved = current.toString();
      if (resolved != startUrl) {
        if (_resolvedUrlCache.length >= 48 && !_resolvedUrlCache.containsKey(startUrl)) {
          _resolvedUrlCache.remove(_resolvedUrlCache.keys.first);
        }
        _resolvedUrlCache[startUrl] = (
          resolved,
          DateTime.now().add(const Duration(minutes: 10)),
        );
      }
      return resolved;
    } catch (e) {
      _log?.warn('API', 'Direct URL resolve fallback for $startUrl: $e');
      return startUrl;
    }
  }

  void invalidateDirectAudioUrl(String streamUrl) {
    _resolvedUrlCache.remove(streamUrl);
  }

  void clearMemoryCache() {
    _memCache.clear();
    _resolvedUrlCache.clear();
  }

  void dispose() {
    catalogVersionListenable.dispose();
    _client.close();
  }
}
