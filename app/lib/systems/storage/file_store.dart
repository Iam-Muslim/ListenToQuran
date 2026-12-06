import 'file_store_web.dart' if (dart.library.io) 'file_store_io.dart' as impl;

/// Platform-safe streaming file storage & LRU stream-cache manager contract.
/// Stores offline files using their REAL detected media extension (.flac, .mp3, .m4a, .ogg, .opus, .wav)
/// so iOS AVPlayer, macOS, Windows, and Android ExoPlayer all decode them natively.
abstract class FileStore {
  static const List<String> knownAudioExtensions = [
    '.flac',
    '.mp3',
    '.m4a',
    '.ogg',
    '.opus',
    '.wav',
  ];

  bool get supportsLocalFiles;

  /// Detects real audio extension from Content-Type, Content-Disposition, or redirected URL
  /// (including Hugging Face XetHub signed CDN URLs where the filename lives in the query string).
  static String detectExtension({
    String? contentType,
    String? contentDisposition,
    Uri? resolvedUri,
  }) {
    final ct = (contentType ?? '').toLowerCase();
    if (ct.contains('flac')) return '.flac';
    if (ct.contains('mpeg') || ct.contains('mp3')) return '.mp3';
    if (ct.contains('mp4') || ct.contains('aac') || ct.contains('m4a')) return '.m4a';
    if (ct.contains('opus')) return '.opus';
    if (ct.contains('ogg')) return '.ogg';
    if (ct.contains('wav')) return '.wav';

    final fromDisp = _matchKnownExt(contentDisposition);
    if (fromDisp != null) return fromDisp;

    final path = (resolvedUri?.path ?? '').toLowerCase();
    for (final ext in knownAudioExtensions) {
      if (path.endsWith(ext)) return ext;
    }

    if (resolvedUri != null && resolvedUri.query.isNotEmpty) {
      try {
        final decodedQuery = Uri.decodeFull(resolvedUri.query);
        final fromQuery = _matchKnownExt(decodedQuery);
        if (fromQuery != null) return fromQuery;
      } catch (_) {}
    }
    return '.flac';
  }

  static String? _matchKnownExt(String? raw) {
    if (raw == null || raw.isEmpty) return null;
    final lower = raw.toLowerCase();
    for (final ext in knownAudioExtensions) {
      if (RegExp('${RegExp.escape(ext)}' r'(?:[";&\s]|$)').hasMatch(lower)) {
        return ext;
      }
    }
    return null;
  }

  Future<String?> getCompletedPath(String saveKey);
  Future<String?> getCachedStreamPath(String saveKey);
  Future<String?> getStreamCacheDirPath();

  /// Promotes an already-cached streamed file directly into permanent offline storage
  /// with zero network usage. Returns the offline path if promoted, else null.
  Future<String?> promoteCachedStreamToOffline(String saveKey, {String? sourceCacheKey});
  Future<int> getPartialSize(String saveKey);

  Future<int> writePartialStream(
    String saveKey,
    Stream<List<int>> byteStream, {
    required bool append,
    required int initialBytes,
    void Function(int totalWritten)? onBytesWritten,
    bool Function()? isCancelled,
  });

  /// Atomically commits `.part` -> `<saveKey><extension>` using the real detected extension.
  Future<String?> commitPartial(String saveKey, {required String extension});

  Future<void> deleteAllForKey(String saveKey);
  Future<Set<String>> listCompletedKeys();

  /// Storage quota & LRU eviction (affects ONLY stream cache, NEVER offline downloads).
  Future<int> getStreamCacheBytes();
  Future<int> getOfflineBytes();
  Future<int> evictStreamCacheToLimit(int maxBytes);
  Future<void> clearStreamCache();

  /// Dedicated disk storage for per-surah word timing JSON (isolated from SharedPreferences & stream cache).
  Future<String?> readTimingJson(String cacheKey);
  Future<void> writeTimingJson(String cacheKey, String rawJson);
  Future<void> deleteTimingPrefix(String keyPrefix);

  /// Materializes bundled app_icon.png to a local file URI for OS lock-screen artwork.
  Future<Uri?> ensureArtworkFileUri();
}

FileStore createFileStore() => impl.createPlatformFileStore();
