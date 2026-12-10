import 'dart:io';
import 'package:flutter/services.dart';
import 'package:path_provider/path_provider.dart';
import 'file_store.dart';

class _IoFileStore implements FileStore {
  Directory? _offlineDir;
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
    final safeExt = FileStore.knownAudioExtensions.contains(extension) ? extension : FileStore.defaultExtension;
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
    File? tmp;
    try {
      final dir = await _ensureTimingDir();
      final safeKey = _safe(cacheKey);
      final stamp = DateTime.now().microsecondsSinceEpoch;
      tmp = File('${dir.path}${Platform.pathSeparator}$safeKey.$stamp.tmp');
      final dst = File('${dir.path}${Platform.pathSeparator}$safeKey.json');
      await tmp.writeAsString(rawJson, flush: true);
      if (await dst.exists()) await dst.delete();
      await tmp.rename(dst.path);
    } catch (_) {
      try {
        if (tmp != null && await tmp.exists()) await tmp.delete();
      } catch (_) {}
    }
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

  Future<int> _dirSizeBytes(Directory dir) async {
    int total = 0;
    try {
      if (!await dir.exists()) return 0;
      await for (final entity in dir.list(recursive: true, followLinks: false)) {
        if (entity is File) {
          try {
            total += await entity.length();
          } catch (_) {}
        }
      }
    } catch (_) {}
    return total;
  }

  Future<void> _clearDir(Directory dir) async {
    try {
      if (!await dir.exists()) return;
      await for (final entity in dir.list()) {
        try {
          await entity.delete(recursive: true);
        } catch (_) {}
      }
    } catch (_) {}
  }

  @override
  Future<int> getOfflineBytes() async => _dirSizeBytes(await _ensureOfflineDir());

  @override
  Future<int> getTimingCacheBytes() async => _dirSizeBytes(await _ensureTimingDir());

  @override
  Future<void> clearAllOfflineFiles() async => _clearDir(await _ensureOfflineDir());

  @override
  Future<void> clearAllTimings() async => _clearDir(await _ensureTimingDir());

  @override
  Future<Uri?> ensureArtworkFileUri() async {
    try {
      final dir = await getApplicationSupportDirectory();
      final file = File('${dir.path}${Platform.pathSeparator}l2q_artwork.png');
      if (!await file.exists() || await file.length() == 0) {
        final data = await rootBundle.load('assets/app_icon.png');
        await file.writeAsBytes(data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes), flush: true);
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
