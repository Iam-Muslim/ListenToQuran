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

/// Production-grade Network & Catalog System (1-file catalog architecture matching the website).
/// - Fetches `catalog.json` + `/api/v1/suwar` ONCE (cached in RAM & disk), so opening any
///   of the 16 reciters or tapping Play on any reciter card is 0 ms with zero extra HTTP calls.
/// - Automatically falls back to `/api/v1/*` endpoints if needed.
/// - Smart `/api/v1/health` catalog freshness check + exponential backoff + offline fallback.
class ApiSystem {
  static const String primaryBaseUrl = 'https://listen2quran.app';
  static const String fallbackBaseUrl = 'https://listen2quraan.pages.dev';
  static const String baseUrl = primaryBaseUrl;
  static const String primaryCatalogUrl = '$primaryBaseUrl/api/v1/catalog';
  static const String fallbackCatalogUrl = '$fallbackBaseUrl/api/v1/catalog';
  static const String hfCatalogUrl =
      'https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/catalog.json';
  static const String _kCatalogVersionKey = 'catalog_updated_version';
  static const String _kCatalogCacheKey = 'hf_catalog_v1';
  static const String _kSuwarCacheKey = 'api_all_suwar';

  final http.Client _client;
  final DiskJsonReader? _readDisk;
  final DiskJsonWriter? _writeDisk;
  final DiskJsonClearer? _clearDiskCache;
  final LogSystem? _log;
  final Duration _baseRetryDelay;

  final Map<String, Map<String, dynamic>> _memCache = {};
  final Map<String, Future<ApiResult<Map<String, dynamic>>>> _inFlight = {};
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
      http.Response? res;
      for (final origin in const [primaryBaseUrl, fallbackBaseUrl]) {
        try {
          final candidate = await _client
              .get(Uri.parse('$origin/api/v1/health'))
              .timeout(const Duration(seconds: 8));
          if (candidate.statusCode == 200) {
            res = candidate;
            break;
          }
        } catch (_) {}
      }
      if (res == null) return false;
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is! Map<String, dynamic>) return false;

      final health = HealthInfo.fromJson(decoded);
      final fingerprint =
          '${health.version}|${health.updated}|${health.totalReciters}|${health.totalSurahs}';
      final prev = _readDisk?.call(_kCatalogVersionKey);
      if (health.updated.isNotEmpty && fingerprint != prev) {
        _log?.info('API', 'Catalog updated ($prev -> $fingerprint); refreshing cache atomically');
        try {
          final refreshed = await _fetchMasterCatalog(forceRefresh: true);
          if (refreshed.isFromOfflineCache) return false;
          final rawReciters = refreshed.data['reciters'];
          if (rawReciters is! List || rawReciters.isEmpty) return false;
          // Preserve freshly fetched master catalog while clearing stale secondary caches.
          final freshCatalog = _memCache[_kCatalogCacheKey];
          final freshRaw = _readDisk?.call(_kCatalogCacheKey);
          _memCache.clear();
          await _clearDiskCache?.call();
          if (freshCatalog != null) _memCache[_kCatalogCacheKey] = freshCatalog;
          if (freshRaw != null && freshRaw.isNotEmpty) {
            await _writeDisk?.call(_kCatalogCacheKey, freshRaw);
          }
          await _writeDisk?.call(_kCatalogVersionKey, fingerprint);
          catalogVersionListenable.value = catalogVersionListenable.value + 1;
          return true;
        } catch (e) {
          _log?.warn('API', 'Atomic catalog refresh failed; keeping existing offline cache: $e');
          return false;
        }
      }
      return false;
    } catch (e) {
      _log?.warn('API', 'Health check skipped (offline?): $e');
      return false;
    }
  }

  Future<ApiResult<Map<String, dynamic>>> _fetchMasterCatalog({bool forceRefresh = false}) async {
    for (final url in const [primaryCatalogUrl, fallbackCatalogUrl]) {
      try {
        final res = await _getJsonWithResilience(
          cacheKey: _kCatalogCacheKey,
          uri: Uri.parse(url),
          forceRefresh: forceRefresh,
          maxAttempts: 1,
          requestTimeout: const Duration(seconds: 6),
          allowOfflineFallback: false,
        );
        if (res.data['reciters'] is List && (res.data['reciters'] as List).isNotEmpty) {
          return res;
        }
      } catch (e) {
        _log?.warn('API', 'Catalog fetch failed on $url, trying next fallback: $e');
      }
    }
    return _getJsonWithResilience(
      cacheKey: _kCatalogCacheKey,
      uri: Uri.parse(hfCatalogUrl),
      forceRefresh: forceRefresh,
    );
  }

  static String _trimSlash(String url) =>
      url.endsWith('/') ? url.substring(0, url.length - 1) : url;

  static Reciter _reciterFromCatalogJson(Map<String, dynamic> raw, AppLang lang) {
    final normalized = Map<String, dynamic>.from(raw);
    normalized['country'] = lang == AppLang.ar
        ? (raw['country_ar'] ?? raw['country_en'] ?? raw['country'] ?? '')
        : (raw['country_en'] ?? raw['country_ar'] ?? raw['country'] ?? '');
    normalized['surah_total'] =
        raw['surah_total'] ?? raw['surah_count'] ?? (raw['available_surahs'] is List ? (raw['available_surahs'] as List).length : 0);
    normalized['server'] = raw['server'] ?? raw['master_base_url'] ?? raw['base_url'] ?? '';
    return Reciter.fromJson(normalized);
  }

  Future<ApiResult<List<Reciter>>> fetchReciters({
    AppLang lang = AppLang.en,
    bool forceRefresh = false,
  }) async {
    // 1. Primary: 1-file catalog.json (identical to the website — loads all 16 reciters + all 1,806 surahs in 1 fetch).
    try {
      final catRes = await _fetchMasterCatalog(forceRefresh: forceRefresh);
      final raw = catRes.data['reciters'];
      if (raw is List && raw.isNotEmpty) {
        final list = raw
            .whereType<Map<String, dynamic>>()
            .where((r) => r['published'] != false)
            .map((r) => _reciterFromCatalogJson(r, lang))
            .toList(growable: false);
        if (list.isNotEmpty) {
          return ApiResult(data: list, isFromOfflineCache: catRes.isFromOfflineCache);
        }
      }
    } catch (e) {
      _log?.warn('API', 'Master catalog fetch fallback to /api/v1/reciters: $e');
    }

    // 2. Fallback: Cloudflare Pages /api/v1/reciters endpoint.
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
    // 1. Primary: 0ms build from the single cached /api/v1/catalog (includes both reciters & suwar).
    try {
      final catRes = await _fetchMasterCatalog(forceRefresh: forceRefresh);
      final embeddedSuwar = catRes.data['suwar'];
      final ApiResult<List<SurahInfo>> suwarRes =
          (embeddedSuwar is List && embeddedSuwar.isNotEmpty)
              ? ApiResult<List<SurahInfo>>(
                  data: embeddedSuwar
                      .whereType<Map<String, dynamic>>()
                      .map(SurahInfo.fromJson)
                      .toList(growable: false),
                  isFromOfflineCache: catRes.isFromOfflineCache,
                )
              : await fetchAllSuwar(forceRefresh: false);
      final rawReciters = catRes.data['reciters'];
      if (rawReciters is List) {
        Map<String, dynamic>? matched;
        for (final item in rawReciters) {
          if (item is Map<String, dynamic> &&
              (item['slug']?.toString() == reciterSlug ||
                  item['id']?.toString() == reciterSlug)) {
            matched = item;
            break;
          }
        }
        if (matched != null) {
          final suwarByNum = <int, SurahInfo>{
            for (final s in suwarRes.data) s.number: s,
          };
          final rawAvail = matched['available_surahs'];
          final avail = rawAvail is List
              ? rawAvail
                  .map((e) => e is int ? e : int.tryParse('$e'))
                  .whereType<int>()
                  .toList(growable: false)
              : const <int>[];

          final masterBase = _trimSlash(
            (matched['master_base_url'] ?? matched['base_url'] ?? '').toString().trim(),
          );
          final masterFmt = (matched['master_format'] ?? 'flac')
              .toString()
              .replaceAll('.', '')
              .trim();
          final refinedBaseRaw = (matched['refined_base_url'] ?? '').toString().trim();
          final refinedBase = refinedBaseRaw.isNotEmpty ? _trimSlash(refinedBaseRaw) : '';
          final rawRefinedAvail = matched['refined_available_surahs'];
          final Set<int>? refinedAvail = rawRefinedAvail is List
              ? rawRefinedAvail
                  .map((e) => e is int ? e : int.tryParse('$e'))
                  .whereType<int>()
                  .toSet()
              : null;
          final streamBaseRaw = (matched['stream_base_url'] ?? '').toString().trim();
          final streamBase = streamBaseRaw.isNotEmpty ? _trimSlash(streamBaseRaw) : '';
          final streamFmt = (matched['stream_format'] ?? 'm4a')
              .toString()
              .replaceAll('.', '')
              .trim();
          final rawStreamAvail = matched['stream_available_surahs'];
          final Set<int>? streamAvail = rawStreamAvail is List
              ? rawStreamAvail
                  .map((e) => e is int ? e : int.tryParse('$e'))
                  .whereType<int>()
                  .toSet()
              : null;
          final serverRaw = (matched['server'] ?? '').toString().trim();
          final serverBase = serverRaw.isNotEmpty
              ? (serverRaw.endsWith('/') ? serverRaw : '$serverRaw/')
              : '$baseUrl/audio/$reciterSlug/';

          if (avail.isNotEmpty && (streamBase.isNotEmpty || refinedBase.isNotEmpty || masterBase.isNotEmpty || serverRaw.isNotEmpty)) {
            final list = avail.map((numVal) {
              final pad = numVal.toString().padLeft(3, '0');
              final info = suwarByNum[numVal];
              final hasStream = streamBase.isNotEmpty &&
                  (streamAvail == null || streamAvail.contains(numVal));
              final hasRefined = refinedBase.isNotEmpty &&
                  refinedAvail != null &&
                  refinedAvail.contains(numVal);

              // Unified 3-tier priority: M4A -> flac_refined -> raw FLAC (or edge /audio/ redirect)
              final fallbackUrl = hasRefined
                  ? '$refinedBase/$pad.flac'
                  : (masterBase.isNotEmpty ? '$masterBase/$pad.$masterFmt' : '$serverBase$pad');
              final primaryUrl = hasStream ? '$streamBase/$pad.$streamFmt' : fallbackUrl;
              return SurahAudio(
                number: numVal,
                nameEn: info?.nameEn ?? 'Surah $numVal',
                nameAr: info?.nameAr ?? '',
                ayahs: info?.ayahs ?? 0,
                audioUrl: primaryUrl,
                downloadUrl: fallbackUrl,
              );
            }).toList(growable: false);
            return ApiResult(
              data: list,
              isFromOfflineCache: catRes.isFromOfflineCache || suwarRes.isFromOfflineCache,
            );
          }
        }
      }
    } catch (e) {
      _log?.warn('API', 'Catalog surah build fallback for $reciterSlug: $e');
    }

    // 2. Fallback: Cloudflare Pages /api/v1/reciters/<slug>.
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
    return ApiResult(data: list, isFromOfflineCache: res.isFromOfflineCache);
  }

  Future<ApiResult<List<SurahInfo>>> fetchAllSuwar({bool forceRefresh = false}) async {
    try {
      final catRes = await _fetchMasterCatalog(forceRefresh: forceRefresh);
      final embedded = catRes.data['suwar'];
      if (embedded is List && embedded.isNotEmpty) {
        final list = embedded
            .whereType<Map<String, dynamic>>()
            .map(SurahInfo.fromJson)
            .toList(growable: false);
        if (list.isNotEmpty) {
          return ApiResult(data: list, isFromOfflineCache: catRes.isFromOfflineCache);
        }
      }
    } catch (_) {}
    final uri = Uri.parse('$baseUrl/api/v1/suwar');
    final res = await _getJsonWithResilience(
      cacheKey: _kSuwarCacheKey,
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
    int maxAttempts = 3,
    Duration requestTimeout = const Duration(seconds: 12),
    bool allowOfflineFallback = true,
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

    final future = _fetchWithRetryAndFallback(
      cacheKey: cacheKey,
      uri: uri,
      maxAttempts: maxAttempts,
      requestTimeout: requestTimeout,
      allowOfflineFallback: allowOfflineFallback,
    );
    _inFlight[cacheKey] = future;
    future.whenComplete(() => _inFlight.remove(cacheKey));
    return future;
  }

  Future<ApiResult<Map<String, dynamic>>> _fetchWithRetryAndFallback({
    required String cacheKey,
    required Uri uri,
    int maxAttempts = 3,
    Duration requestTimeout = const Duration(seconds: 12),
    bool allowOfflineFallback = true,
  }) async {
    Object? lastError;

    for (int attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        final res = await _client.get(uri).timeout(requestTimeout);
        if (res.statusCode == 200) {
          final ct = (res.headers['content-type'] ?? '').toLowerCase();
          if (ct.contains('text/html')) {
            throw const ApiException('Unexpected HTML response');
          }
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

      if (attempt < maxAttempts - 1) {
        await Future<void>.delayed(_baseRetryDelay * (1 << attempt));
      }
    }

    if (!allowOfflineFallback) {
      throw ApiException('Origin unreachable: $lastError');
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

  void clearMemoryCache() {
    _memCache.clear();
  }

  void dispose() {
    catalogVersionListenable.dispose();
    _client.close();
  }
}
