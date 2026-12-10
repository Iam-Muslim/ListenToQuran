import 'dart:io';
import 'redirect_resolver.dart';

class _CachedTarget {
  final String resolvedUrl;
  final DateTime expiresAt;

  const _CachedTarget(this.resolvedUrl, this.expiresAt);
}

/// IO implementation of [AudioRedirectResolver].
/// - Follows up to 3 lightweight HEAD 30x hops without downloading audio bytes.
/// - Stops immediately upon receiving a signed CDN target (e.g. `cdn.hf.co` / `Expires=`)
///   so ExoPlayer/AVPlayer Range probes and Ogg seeks hit the CDN directly with 0 redirects.
/// - Deduplicates concurrent resolves for the same URL and caps RAM cache at 32 entries.
class _IoAudioRedirectResolver implements AudioRedirectResolver {
  static const int _maxEntries = 32;
  static const int _maxHops = 3;
  static const Duration _timeout = Duration(seconds: 3);
  static const Duration _defaultTtl = Duration(minutes: 10);
  static const Duration _maxTtl = Duration(minutes: 15);
  static const Duration _expirySafetyMargin = Duration(minutes: 2);

  final HttpClient _client = HttpClient()
    ..connectionTimeout = _timeout
    ..idleTimeout = const Duration(seconds: 15);
  final Map<String, _CachedTarget> _cache = {};
  final Map<String, Future<String>> _inFlight = {};
  bool _disposed = false;

  @override
  String? peek(String url) {
    if (_disposed || url.isEmpty) return null;
    final hit = _cache[url];
    if (hit == null) return null;
    if (DateTime.now().isBefore(hit.expiresAt)) {
      return hit.resolvedUrl;
    }
    _cache.remove(url);
    return null;
  }

  @override
  Future<String> resolve(String url) {
    if (_disposed || url.isEmpty) return Future<String>.value(url);
    final uri = Uri.tryParse(url);
    if (uri == null || (uri.scheme != 'http' && uri.scheme != 'https')) {
      return Future<String>.value(url);
    }

    // Already a direct signed CDN URL? Skip probing.
    if (_isTerminalSignedCdn(uri)) {
      return Future<String>.value(url);
    }

    final now = DateTime.now();
    final hit = _cache[url];
    if (hit != null && now.isBefore(hit.expiresAt)) {
      return Future<String>.value(hit.resolvedUrl);
    }
    if (hit != null) {
      _cache.remove(url);
    }

    final pending = _inFlight[url];
    if (pending != null) return pending;

    final future = _resolveHops(url, uri);
    _inFlight[url] = future;
    future.whenComplete(() => _inFlight.remove(url));
    return future;
  }

  Future<String> _resolveHops(String originalUrl, Uri startUri) async {
    Uri current = startUri;
    try {
      for (int hop = 0; hop < _maxHops; hop++) {
        if (_disposed) return originalUrl;
        final req = await _client.headUrl(current).timeout(_timeout);
        req.followRedirects = false;
        final res = await req.close().timeout(_timeout);
        try { await res.drain<void>().timeout(_timeout); } catch (_) {}

        final isRedirect = res.statusCode == HttpStatus.movedTemporarily ||
            res.statusCode == HttpStatus.movedPermanently ||
            res.statusCode == HttpStatus.seeOther ||
            res.statusCode == HttpStatus.temporaryRedirect ||
            res.statusCode == HttpStatus.permanentRedirect;

        if (!isRedirect) {
          break;
        }

        final loc = res.headers.value(HttpHeaders.locationHeader);
        if (loc == null || loc.isEmpty) break;
        final next = current.resolve(loc);
        current = next;

        // Signed CDN Location received (e.g. HF -> us.aws.cdn.hf.co): stop immediately.
        if (_isTerminalSignedCdn(current)) {
          break;
        }
      }
    } catch (_) {
      return originalUrl;
    }

    final resolved = current.toString();
    if (!_disposed && resolved != originalUrl) {
      _putCache(originalUrl, resolved, current);
    }
    return resolved;
  }

  bool _isTerminalSignedCdn(Uri uri) {
    final host = uri.host.toLowerCase();
    if (host.contains('cdn.hf.co') ||
        host.contains('cdn-lfs') ||
        host.contains('cas-bridge') ||
        host.endsWith('.hf.co')) {
      return true;
    }
    final qp = uri.queryParameters;
    return qp.containsKey('Expires') ||
        qp.containsKey('Signature') ||
        qp.containsKey('X-Amz-Signature');
  }

  void _putCache(String originalUrl, String resolvedUrl, Uri resolvedUri) {
    final now = DateTime.now();
    DateTime expiresAt = now.add(_defaultTtl);

    final rawExpires = resolvedUri.queryParameters['Expires'];
    if (rawExpires != null) {
      final epochSec = int.tryParse(rawExpires);
      if (epochSec != null) {
        final serverExpiry = DateTime.fromMillisecondsSinceEpoch(
          epochSec * 1000,
          isUtc: true,
        ).toLocal().subtract(_expirySafetyMargin);
        final maxAllowed = now.add(_maxTtl);
        if (serverExpiry.isAfter(now)) {
          expiresAt = serverExpiry.isBefore(maxAllowed) ? serverExpiry : maxAllowed;
        } else {
          // Already near expiry — do not cache.
          return;
        }
      }
    }

    if (_cache.length >= _maxEntries && !_cache.containsKey(originalUrl)) {
      _cache.remove(_cache.keys.first);
    }
    _cache[originalUrl] = _CachedTarget(resolvedUrl, expiresAt);
  }

  @override
  void invalidate(String url) {
    _cache.remove(url);
  }

  @override
  void dispose() {
    _disposed = true;
    _cache.clear();
    _inFlight.clear();
    _client.close(force: true);
  }
}

AudioRedirectResolver createResolver() => _IoAudioRedirectResolver();
