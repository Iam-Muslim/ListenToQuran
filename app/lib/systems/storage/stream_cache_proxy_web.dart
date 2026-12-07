import 'stream_cache_proxy.dart';

class _WebNoopStreamCacheProxy implements StreamCacheProxy {
  @override
  Future<void> start({
    required String? cacheDirPath,
    required Future<void> Function() onCacheCommitted,
  }) async {}

  @override
  String wrapUrl({
    required String saveKey,
    required String upstreamUrl,
  }) =>
      upstreamUrl;

  @override
  void cacheInBackground({
    required String saveKey,
    required String upstreamUrl,
  }) {}

  @override
  void cancelBackgroundCache() {}

  @override
  Future<void> dispose() async {}
}

StreamCacheProxy createPlatformProxy() => _WebNoopStreamCacheProxy();
