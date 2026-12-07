import 'stream_cache_proxy_web.dart'
    if (dart.library.io) 'stream_cache_proxy_io.dart' as impl;

/// Decoupled background offline stream cacher.
/// Playback ALWAYS streams directly via native ExoPlayer / AVPlayer / libmpv
/// (`AudioSource.uri`) for instant start and instant HTTP/2 seeking, while this
/// service quietly caches played surahs to disk in the background once playback
/// is smoothly running — cancelling immediately if the player buffers or switches tracks.
abstract class StreamCacheProxy {
  Future<void> start({
    required String? cacheDirPath,
    required Future<void> Function() onCacheCommitted,
  });

  /// Returns [upstreamUrl] directly so native ExoPlayer / AVPlayer streams with zero proxy overhead.
  String wrapUrl({
    required String saveKey,
    required String upstreamUrl,
  });

  /// Quietly caches [upstreamUrl] to disk in the background (for 0-byte offline replay later).
  /// Safe to call repeatedly; skips already-cached files and cancels any prior background fetch.
  void cacheInBackground({
    required String saveKey,
    required String upstreamUrl,
  });

  /// Immediately aborts any active background cache download (e.g. when player buffers or skips).
  void cancelBackgroundCache();

  Future<void> dispose();
}

StreamCacheProxy createStreamCacheProxy() => impl.createPlatformProxy();
