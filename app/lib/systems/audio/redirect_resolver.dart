import 'redirect_resolver_web.dart'
    if (dart.library.io) 'redirect_resolver_io.dart' as impl;

/// Resolves redirect-backed audio URLs (e.g., Hugging Face -> signed CDN URL)
/// once and caches the direct target for its short TTL so ExoPlayer / AVPlayer
/// Range probes and seeks skip repeated 302 hops.
abstract class AudioRedirectResolver {
  /// Synchronously returns an already-cached direct CDN URL if fresh, or null on cache miss.
  String? peek(String url);
  Future<String> resolve(String url);
  void invalidate(String url);
  void dispose();
}

AudioRedirectResolver createAudioRedirectResolver() => impl.createResolver();
