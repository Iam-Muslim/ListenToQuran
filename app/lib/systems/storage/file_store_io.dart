import 'dart:io';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'file_store.dart';

class _IoFileStore implements FileStore {
  Directory? _offlineDir;
  Directory? _justAudioCacheDir;
  Directory? _timingDir;

  String _safe(String key) => key.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  Future<Directory> _ensureOfflineDir() async {
    if (_offlineDir != null) return _offlineDir!;
    final base = await getApplicationSupportDirectory();
    final dir = Directory('${base.path}${Platform.pathSeparator}l2q_offline');
    if (!await dir.exists()) await dir.create(recursive: true);
    _offlineDir = dir;
    return dir;
  }

  Future<Directory> _ensureJustAudioCacheDir() async {
    if (_justAudioCacheDir != null) return _justAudioCacheDir!;
    final base = await getApplicationSupportDirectory();
    final dir = Directory('${base.path}${Platform.pathSeparator}l2q_stream_cache');
    if (!await dir.exists()) await dir.create(recursive: true);
    _justAudioCacheDir = dir;
    return dir;
  }

  Future<Directory> _ensureTimingDir() async {
    if (_timingDir != null) return _timingDir!;
    final base = await getApplicationSupportDirectory();
    final dir = Directory('${base.path}${Platform.pathSeparator}l2q_timings');
    if (!await dir.exists()) await dir.create(recursive: true);
    _timingDir = dir;
    return dir;
  }

  Future<File> _partFile(String key) async {
    final dir = await _ensureOfflineDir();
    return File('${dir.path}${Platform.pathSeparator}${_safe(key)}.part');
  }

  @override
  bool get supportsLocalFiles => true;

  @override
  Future<String?> getCompletedPath(String saveKey) async {
    try {
      final dir = await _ensureOfflineDir();
      final prefix = _safe(saveKey);
      for (final ext in FileStore.knownAudioExtensions) {
        final f = File('${dir.path}${Platform.pathSeparator}$prefix$ext');
        if (await f.exists()) return f.path;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<String?> getCachedStreamPath(String saveKey) async {
    try {
      final dir = await _ensureJustAudioCacheDir();
      final prefix = _safe(saveKey);
      for (final ext in FileStore.knownAudioExtensions) {
        final f = File('${dir.path}${Platform.pathSeparator}$prefix$ext');
        if (await f.exists() && await f.length() > 0) {
          // Touch modified timestamp for LRU eviction accuracy.
          try {
            await f.setLastModified(DateTime.now());
          } catch (_) {}
          return f.path;
        }
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<String?> getStreamCacheDirPath() async {
    try {
      return (await _ensureJustAudioCacheDir()).path;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<String?> promoteCachedStreamToOffline(
    String saveKey, {
    String? sourceCacheKey,
  }) async {
    try {
      final cacheDir = await _ensureJustAudioCacheDir();
      final offlineDir = await _ensureOfflineDir();
      final srcPrefix = _safe(sourceCacheKey ?? saveKey);
      final dstPrefix = _safe(saveKey);
      for (final ext in FileStore.knownAudioExtensions) {
        final src = File('${cacheDir.path}${Platform.pathSeparator}$srcPrefix$ext');
        if (await src.exists() && await src.length() > 0) {
          final dst = File('${offlineDir.path}${Platform.pathSeparator}$dstPrefix$ext');
          if (await dst.exists()) await dst.delete();
          await src.copy(dst.path);
          return dst.path;
        }
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<int> getPartialSize(String saveKey) async {
    final f = await _partFile(saveKey);
    return await f.exists() ? await f.length() : 0;
  }

  @override
  Future<int> writePartialStream(
    String saveKey,
    Stream<List<int>> byteStream, {
    required bool append,
    required int initialBytes,
    void Function(int totalWritten)? onBytesWritten,
    bool Function()? isCancelled,
  }) async {
    final part = await _partFile(saveKey);
    final sink = part.openWrite(mode: append ? FileMode.append : FileMode.write);
    int written = append ? initialBytes : 0;

    try {
      await for (final chunk in byteStream) {
        if (isCancelled?.call() == true) {
          throw const _DownloadCancelled();
        }
        sink.add(chunk);
        written += chunk.length;
        onBytesWritten?.call(written);
      }
      await sink.flush();
      return written;
    } finally {
      await sink.close();
    }
  }

  @override
  Future<String?> commitPartial(String saveKey, {required String extension}) async {
    final part = await _partFile(saveKey);
    if (!await part.exists()) return null;
    final dir = await _ensureOfflineDir();
    final safeExt = FileStore.knownAudioExtensions.contains(extension) ? extension : '.flac';
    final prefix = _safe(saveKey);

    // Remove any older file for this key under a different extension.
    for (final ext in FileStore.knownAudioExtensions) {
      final old = File('${dir.path}${Platform.pathSeparator}$prefix$ext');
      if (await old.exists()) await old.delete();
    }

    final dst = File('${dir.path}${Platform.pathSeparator}$prefix$safeExt');
    await part.rename(dst.path);
    return dst.path;
  }

  @override
  Future<void> deleteAllForKey(String saveKey) async {
    final dir = await _ensureOfflineDir();
    final prefix = _safe(saveKey);
    for (final ext in FileStore.knownAudioExtensions) {
      final f = File('${dir.path}${Platform.pathSeparator}$prefix$ext');
      if (await f.exists()) await f.delete();
    }
    final part = await _partFile(saveKey);
    if (await part.exists()) await part.delete();
  }

  @override
  Future<Set<String>> listCompletedKeys() async {
    try {
      final dir = await _ensureOfflineDir();
    final keys = <String>{};
    await for (final entity in dir.list()) {
      if (entity is! File) continue;
      final name = entity.uri.pathSegments.last;
      for (final ext in FileStore.knownAudioExtensions) {
        if (name.endsWith(ext)) {
          keys.add(name.substring(0, name.length - ext.length));
          break;
        }
      }
    }
      return keys;
    } catch (_) {
      return const {};
    }
  }

  Future<int> _dirBytes(Directory dir) async {
    try {
      int total = 0;
      await for (final e in dir.list(recursive: true)) {
        if (e is File) total += await e.length();
      }
      return total;
    } catch (_) {
      return 0;
    }
  }

  @override
  Future<int> getStreamCacheBytes() async => _dirBytes(await _ensureJustAudioCacheDir());

  @override
  Future<int> getOfflineBytes() async => _dirBytes(await _ensureOfflineDir());

  @override
  Future<int> evictStreamCacheToLimit(int maxBytes) async {
    if (maxBytes <= 0) return 0;
    final dir = await _ensureJustAudioCacheDir();
    final entries = <(File, FileStat)>[];
    int total = 0;

    final staleCutoff = DateTime.now().subtract(const Duration(hours: 1));
    await for (final e in dir.list(recursive: true)) {
      if (e is File) {
        final stat = await e.stat();
        final isOrphan =
            e.path.endsWith('.blk.tmp') || e.path.endsWith('.stream.part');
        if (isOrphan && stat.modified.isBefore(staleCutoff)) {
          try {
            await e.delete();
          } catch (_) {}
          continue;
        }
        entries.add((e, stat));
        total += stat.size;
      }
    }

    if (total <= maxBytes) return 0;

    // Evict audio chunks/files LRU first, keeping tiny .meta.json files last.
    entries.sort((a, b) {
      final aMeta = a.$1.path.endsWith('.meta.json') ? 1 : 0;
      final bMeta = b.$1.path.endsWith('.meta.json') ? 1 : 0;
      if (aMeta != bMeta) return aMeta.compareTo(bMeta);
      return a.$2.modified.compareTo(b.$2.modified);
    });
    int freed = 0;
    for (final item in entries) {
      if (total - freed <= maxBytes) break;
      try {
        await item.$1.delete();
        freed += item.$2.size;
      } catch (_) {}
    }
    return freed;
  }

  @override
  Future<void> clearStreamCache() async {
    final dir = await _ensureJustAudioCacheDir();
    await for (final e in dir.list(recursive: false)) {
      try {
        await e.delete(recursive: true);
      } catch (_) {}
    }
  }

  @override
  Future<String?> readTimingJson(String cacheKey) async {
    try {
      final dir = await _ensureTimingDir();
      final f = File('${dir.path}${Platform.pathSeparator}${_safe(cacheKey)}.json');
      if (!await f.exists()) return null;
      final content = await f.readAsString();
      return content.isEmpty ? null : content;
    } catch (_) {
      return null;
    }
  }

  @override
  Future<void> writeTimingJson(String cacheKey, String rawJson) async {
    try {
      final dir = await _ensureTimingDir();
      final safeKey = _safe(cacheKey);
      final tmp = File('${dir.path}${Platform.pathSeparator}$safeKey.json.tmp');
      final dst = File('${dir.path}${Platform.pathSeparator}$safeKey.json');
      await tmp.writeAsString(rawJson, flush: true);
      if (await dst.exists()) await dst.delete();
      await tmp.rename(dst.path);
    } catch (_) {}
  }

  @override
  Future<void> deleteTimingPrefix(String keyPrefix) async {
    try {
      final dir = await _ensureTimingDir();
      final safePrefix = _safe(keyPrefix);
      await for (final entity in dir.list()) {
        if (entity is! File) continue;
        final name = entity.uri.pathSegments.last;
        if (name.startsWith(safePrefix)) {
          try {
            await entity.delete();
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  @override
  Future<Uri?> ensureArtworkFileUri() async {
    try {
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}${Platform.pathSeparator}l2q_artwork.png');
      if (!await file.exists()) {
        final data = await rootBundle.load('assets/app_icon.png');
        await file.writeAsBytes(data.buffer.asUint8List(), flush: true);
      }
      return Uri.file(file.path);
    } catch (_) {
      return null;
    }
  }
}

class _DownloadCancelled implements Exception {
  const _DownloadCancelled();
}

FileStore createPlatformFileStore() => _IoFileStore();
