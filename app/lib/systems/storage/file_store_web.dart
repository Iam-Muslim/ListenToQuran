import 'file_store.dart';

class _WebFileStore implements FileStore {
  @override
  bool get supportsLocalFiles => false;

  @override
  Future<String?> getCompletedPath(String saveKey) async => null;

  @override
  Future<String?> getCachedStreamPath(String saveKey) async => null;

  @override
  Future<String?> getStreamCacheDirPath() async => null;

  @override
  Future<String?> promoteCachedStreamToOffline(String saveKey, {String? sourceCacheKey}) async => null;

  @override
  Future<int> getPartialSize(String saveKey) async => 0;

  @override
  Future<int> writePartialStream(
    String saveKey,
    Stream<List<int>> byteStream, {
    required bool append,
    required int initialBytes,
    void Function(int totalWritten)? onBytesWritten,
    bool Function()? isCancelled,
  }) async =>
      0;

  @override
  Future<String?> commitPartial(String saveKey, {required String extension}) async => null;

  @override
  Future<void> deleteAllForKey(String saveKey) async {}

  @override
  Future<Set<String>> listCompletedKeys() async => const {};

  @override
  Future<int> getStreamCacheBytes() async => 0;

  @override
  Future<int> getOfflineBytes() async => 0;

  @override
  Future<int> evictStreamCacheToLimit(int maxBytes) async => 0;

  @override
  Future<void> clearStreamCache() async {}

  @override
  Future<String?> readTimingJson(String cacheKey) async => null;

  @override
  Future<void> writeTimingJson(String cacheKey, String rawJson) async {}

  @override
  Future<void> deleteTimingPrefix(String keyPrefix) async {}

  @override
  Future<Uri?> ensureArtworkFileUri() async => null;
}

FileStore createPlatformFileStore() => _WebFileStore();
