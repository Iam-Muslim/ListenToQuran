import 'stream_cache_proxy_web.dart'
    if (dart.library.io) 'stream_cache_proxy_io.dart' as impl;

/// Single-pass local HTTP tee proxy:
/// Downloads audio bytes ONCE from the internet, streams them immediately to
/// the audio player with zero extra wait, and simultaneously writes the exact
/// same bytes into the persistent LRU stream cache for offline playback later.
abstract class StreamCacheProxy {
  Future<void> start({
    required String? cacheDirPath,
    required Future<void> Function() onCacheCommitted,
  });

  /// Returns a local 127.0.0.1 proxy URL that streams & caches in one pass,
  /// or [upstreamUrl] directly on Web / if proxy is unavailable.
  String wrapUrl({
    required String saveKey,
    required String upstreamUrl,
  });

  Future<void> dispose();
}

StreamCacheProxy createStreamCacheProxy() => impl.createPlatformProxy();
