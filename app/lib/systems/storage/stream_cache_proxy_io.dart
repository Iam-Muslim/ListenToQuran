import 'dart:async';
import 'dart:io';
import 'file_store.dart';
import 'stream_cache_proxy.dart';

/// Zero-Proxy Native Streaming + Decoupled Background Offline Cacher.
/// - Playback NEVER passes through a Dart HttpServer; native ExoPlayer / AVPlayer
///   streams directly over HTTPS/HTTP2 for instant start and instant Ogg/FLAC seeking.
/// - Once a surah is smoothly playing, [cacheInBackground] saves it atomically to
///   `l2q_stream_cache/{safeKey}{ext}` so subsequent plays open locally via `AudioSource.file`.
/// - Capped at 30 MB per auto-cached surah (covers ~105/114 Opus surahs without silently
///   burning 115 MB on a 2-hour surah; users can explicitly tap Download for any surah).
/// - Aborts immediately on [cancelBackgroundCache] (buffering, pause, skip) so playback
///   always gets 100% of available bandwidth.
class _IoStreamCacheProxy implements StreamCacheProxy {
  static const int _maxAutoCacheBytes = 30 * 1024 * 1024; // 30 MB
  static const Duration _timeout = Duration(seconds: 15);

  HttpClient? _httpClient;
  String? _cacheDirPath;
  Future<void> Function()? _onCacheCommitted;
  int _jobGen = 0;
  bool _disposed = false;

  String _safe(String key) => key.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  @override
  Future<void> start({
    required String? cacheDirPath,
    required Future<void> Function() onCacheCommitted,
  }) async {
    if (cacheDirPath == null || cacheDirPath.isEmpty) return;
    _cacheDirPath = cacheDirPath;
    _onCacheCommitted = onCacheCommitted;
    _httpClient ??= HttpClient()
      ..connectionTimeout = _timeout
      ..idleTimeout = const Duration(seconds: 20);
  }

  @override
  String wrapUrl({
    required String saveKey,
    required String upstreamUrl,
  }) =>
      upstreamUrl;

  @override
  void cancelBackgroundCache() {
    _jobGen++;
  }

  @override
  void cacheInBackground({
    required String saveKey,
    required String upstreamUrl,
  }) {
    if (_disposed || _cacheDirPath == null || _httpClient == null) return;
    final gen = ++_jobGen;
    unawaited(_runBackgroundCache(gen, saveKey, upstreamUrl));
  }

  Future<void> _runBackgroundCache(
    int gen,
    String saveKey,
    String upstreamUrl,
  ) async {
    final dirPath = _cacheDirPath;
    final client = _httpClient;
    if (dirPath == null || client == null) return;

    final safeKey = _safe(saveKey);
    // Already cached on disk? Skip immediately.
    for (final ext in FileStore.knownAudioExtensions) {
      final existing = File('$dirPath${Platform.pathSeparator}$safeKey$ext');
      try {
        if (await existing.exists() && await existing.length() > 0) return;
      } catch (_) {}
    }

    final tmp = File('$dirPath${Platform.pathSeparator}$safeKey.stream.part');
    IOSink? sink;
    try {
      final req = await client.getUrl(Uri.parse(upstreamUrl)).timeout(_timeout);
      req.followRedirects = true;
      final res = await req.close().timeout(_timeout);
      if (gen != _jobGen || _disposed) {
        try {
          await res.drain<void>().timeout(const Duration(seconds: 2));
        } catch (_) {}
        return;
      }
      if (res.statusCode != HttpStatus.ok) {
        try {
          await res.drain<void>().timeout(const Duration(seconds: 2));
        } catch (_) {}
        return;
      }
      final expectedLen = res.contentLength;
      if (expectedLen > _maxAutoCacheBytes) {
        try {
          await res.drain<void>().timeout(const Duration(seconds: 2));
        } catch (_) {}
        return;
      }

      Uri resolvedUri = Uri.parse(upstreamUrl);
      for (final hop in res.redirects) {
        resolvedUri = resolvedUri.resolveUri(hop.location);
      }
      final ext = FileStore.detectExtension(
        contentType: res.headers.value(HttpHeaders.contentTypeHeader),
        contentDisposition: res.headers.value('content-disposition'),
        resolvedUri: resolvedUri,
      );

      sink = tmp.openWrite(mode: FileMode.write);
      int written = 0;
      await for (final chunk in res.timeout(_timeout)) {
        if (gen != _jobGen || _disposed) {
          await _cleanup(sink, tmp);
          return;
        }
        written += chunk.length;
        if (written > _maxAutoCacheBytes) {
          await _cleanup(sink, tmp);
          return;
        }
        sink.add(chunk);
      }

      if (gen != _jobGen || _disposed) {
        await _cleanup(sink, tmp);
        return;
      }

      await sink.flush();
      await sink.close();
      sink = null;

      if (written > 0 && (expectedLen <= 0 || written == expectedLen)) {
        final target = File('$dirPath${Platform.pathSeparator}$safeKey$ext');
        if (await target.exists()) await target.delete();
        await tmp.rename(target.path);
        unawaited(_onCacheCommitted?.call());
      } else {
        await _cleanup(null, tmp);
      }
    } catch (_) {
      await _cleanup(sink, tmp);
    }
  }

  Future<void> _cleanup(IOSink? sink, File tmp) async {
    try {
      await sink?.close();
    } catch (_) {}
    try {
      if (await tmp.exists()) await tmp.delete();
    } catch (_) {}
  }

  @override
  Future<void> dispose() async {
    _disposed = true;
    _jobGen++;
    _httpClient?.close(force: true);
    _httpClient = null;
  }
}

StreamCacheProxy createPlatformProxy() => _IoStreamCacheProxy();
