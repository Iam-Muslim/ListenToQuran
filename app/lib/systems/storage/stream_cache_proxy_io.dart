import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'file_store.dart';
import 'stream_cache_proxy.dart';

class _TrackMeta {
  final int totalBytes;
  final String contentType;
  final String ext;

  const _TrackMeta({
    required this.totalBytes,
    required this.contentType,
    required this.ext,
  });

  Map<String, dynamic> toJson() => {
        'totalBytes': totalBytes,
        'contentType': contentType,
        'ext': ext,
      };

  static _TrackMeta? fromJson(Map<String, dynamic> m) {
    final total = (m['totalBytes'] as num?)?.toInt() ?? 0;
    if (total <= 0) return null;
    return _TrackMeta(
      totalBytes: total,
      contentType: (m['contentType'] ?? 'audio/flac').toString(),
      ext: (m['ext'] ?? '.flac').toString(),
    );
  }
}

/// Demand-Driven 1 MB Sparse Block-Range Caching Proxy (Spotify / ExoPlayer SimpleCache model).
/// - Fetches ONLY the 1 MB chunks actually requested by the audio player's 10–45s buffer window.
/// - Enforces strict TCP backpressure via `await res.flush()` so pausing/stopping halfway through
///   a 2.5-hour surah (e.g. Al-Baqarah) NEVER downloads the rest of the file.
/// - Any 1 MB chunks already listened to stay cached on disk for 0-byte replay & instant scrubbing.
class _IoStreamCacheProxy implements StreamCacheProxy {
  static const int _chunkSize = 1024 * 1024; // 1 MB fixed sparse blocks

  HttpServer? _server;
  HttpClient? _httpClient;
  String? _cacheDirPath;
  Future<void> Function()? _onCacheCommitted;

  final Map<String, String> _registeredUrls = {};
  final Map<String, _TrackMeta> _metaCache = {};
  final Map<String, Future<File?>> _inFlightChunks = {};
  final Set<String> _touchedChunks = {};
  int _chunksSinceEvict = 0;
  DateTime _lastEvictAt = DateTime.fromMillisecondsSinceEpoch(0);

  String _safe(String key) => key.replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  @override
  Future<void> start({
    required String? cacheDirPath,
    required Future<void> Function() onCacheCommitted,
  }) async {
    if (cacheDirPath == null || cacheDirPath.isEmpty) return;
    _cacheDirPath = cacheDirPath;
    _onCacheCommitted = onCacheCommitted;
    try {
      _httpClient = HttpClient()
        ..connectionTimeout = const Duration(seconds: 12);
      _server = await HttpServer.bind(InternetAddress.loopbackIPv4, 0);
      _server!.listen(_handleRequest);
    } catch (_) {
      _server = null;
    }
  }

  @override
  String wrapUrl({
    required String saveKey,
    required String upstreamUrl,
  }) {
    final srv = _server;
    if (srv == null || _cacheDirPath == null) return upstreamUrl;
    final safeKey = _safe(saveKey);
    if (_registeredUrls.length >= 64 && !_registeredUrls.containsKey(safeKey)) {
      _registeredUrls.remove(_registeredUrls.keys.first);
    }
    _registeredUrls[safeKey] = upstreamUrl;
    return 'http://127.0.0.1:${srv.port}/s/$safeKey';
  }

  File _metaFile(String safeKey) =>
      File('$_cacheDirPath${Platform.pathSeparator}$safeKey.meta.json');

  Directory _chunksDir(String safeKey) =>
      Directory('$_cacheDirPath${Platform.pathSeparator}${safeKey}_chunks');

  File _chunkFile(String safeKey, int chunkIndex) => File(
        '$_cacheDirPath${Platform.pathSeparator}${safeKey}_chunks${Platform.pathSeparator}$chunkIndex.blk',
      );

  static String _mimeForExtension(String ext, String rawContentType) {
    final ct = rawContentType.toLowerCase();
    if (ct.startsWith('audio/') && !ct.contains('octet-stream')) {
      return rawContentType;
    }
    switch (ext.toLowerCase()) {
      case '.opus':
      case '.ogg':
        return 'audio/ogg';
      case '.m4a':
        return 'audio/mp4';
      case '.mp3':
        return 'audio/mpeg';
      case '.wav':
        return 'audio/wav';
      default:
        return 'audio/flac';
    }
  }

  static String? _explicitUrlExt(String url) {
    final uri = Uri.tryParse(url);
    if (uri == null) return null;
    final path = uri.path.toLowerCase();
    for (final ext in FileStore.knownAudioExtensions) {
      if (path.endsWith(ext)) return ext;
    }
    if (uri.query.isNotEmpty) {
      try {
        final q = Uri.decodeFull(uri.query).toLowerCase();
        for (final ext in FileStore.knownAudioExtensions) {
          if (RegExp('${RegExp.escape(ext)}' r'(?:[";&\s]|$)').hasMatch(q)) {
            return ext;
          }
        }
      } catch (_) {}
    }
    return null;
  }

  Future<void> _purgeKeyCache(String safeKey) async {
    _metaCache.remove(safeKey);
    try {
      final mf = _metaFile(safeKey);
      if (await mf.exists()) await mf.delete();
      final dir = _chunksDir(safeKey);
      if (await dir.exists()) await dir.delete(recursive: true);
    } catch (_) {}
  }

  Future<_TrackMeta?> _resolveMeta(String safeKey, String upstreamUrl) async {
    final expectedExt = _explicitUrlExt(upstreamUrl);
    final mem = _metaCache[safeKey];
    if (mem != null) {
      if (expectedExt != null && mem.ext != expectedExt) {
        await _purgeKeyCache(safeKey);
      } else {
        return mem;
      }
    }

    final mf = _metaFile(safeKey);
    if (await mf.exists()) {
      try {
        final decoded = jsonDecode(await mf.readAsString());
        if (decoded is Map<String, dynamic>) {
          final parsed = _TrackMeta.fromJson(decoded);
          if (parsed != null) {
            if (expectedExt != null && parsed.ext != expectedExt) {
              await _purgeKeyCache(safeKey);
            } else {
              _metaCache[safeKey] = parsed;
              return parsed;
            }
          }
        }
      } catch (_) {}
    }

    final client = _httpClient;
    if (client == null) return null;

    // 1-byte Range probe (0 wasted bandwidth) — returns exact totalBytes & Content-Type
    try {
      final req = await client.getUrl(Uri.parse(upstreamUrl));
      req.followRedirects = true;
      req.headers.set(HttpHeaders.rangeHeader, 'bytes=0-0');
      final res = await req.close().timeout(const Duration(seconds: 12));
      await res.drain<void>();

      int total = 0;
      final cr = res.headers.value(HttpHeaders.contentRangeHeader);
      if (cr != null) {
        final slash = cr.lastIndexOf('/');
        if (slash != -1) {
          total = int.tryParse(cr.substring(slash + 1).trim()) ?? 0;
        }
      }
      if (total <= 0 && res.contentLength > 0) {
        total = res.contentLength;
      }
      if (total <= 0) return null;

      final rawCt = res.headers.value(HttpHeaders.contentTypeHeader) ?? '';
      final rawDisp = res.headers.value('content-disposition');
      final ext = FileStore.detectExtension(
        contentType: rawCt,
        contentDisposition: rawDisp,
        resolvedUri: Uri.parse(upstreamUrl),
      );
      final ct = _mimeForExtension(ext, rawCt);
      final meta = _TrackMeta(totalBytes: total, contentType: ct, ext: ext);
      if (_metaCache.length >= 64 && !_metaCache.containsKey(safeKey)) {
        _metaCache.remove(_metaCache.keys.first);
      }
      _metaCache[safeKey] = meta;
      try {
        await mf.writeAsString(jsonEncode(meta.toJson()), flush: true);
      } catch (_) {}
      return meta;
    } catch (_) {
      return null;
    }
  }

  /// Fetches a single 1 MB block atomically to disk (deduplicated if concurrent requests hit same block).
  Future<File?> _ensureChunk({
    required String safeKey,
    required String upstreamUrl,
    required int chunkIndex,
    required int totalBytes,
  }) async {
    final file = _chunkFile(safeKey, chunkIndex);
    final start = chunkIndex * _chunkSize;
    final end = (start + _chunkSize - 1) >= totalBytes
        ? (totalBytes - 1)
        : (start + _chunkSize - 1);
    final expectedLen = end - start + 1;

    if (await file.exists()) {
      try {
        if (await file.length() == expectedLen) {
          final touchKey = '${safeKey}_$chunkIndex';
          if (_touchedChunks.add(touchKey)) {
            if (_touchedChunks.length > 128) _touchedChunks.clear();
            try {
              await file.setLastModified(DateTime.now());
            } catch (_) {}
          }
          return file;
        }
      } catch (_) {}
    }

    final flightKey = '${safeKey}_$chunkIndex';
    final existing = _inFlightChunks[flightKey];
    if (existing != null) return existing;

    final future = _downloadChunk(
      safeKey: safeKey,
      upstreamUrl: upstreamUrl,
      chunkIndex: chunkIndex,
      start: start,
      end: end,
      expectedLen: expectedLen,
      targetFile: file,
    );
    _inFlightChunks[flightKey] = future;
    future.whenComplete(() => _inFlightChunks.remove(flightKey));
    return future;
  }

  Future<File?> _downloadChunk({
    required String safeKey,
    required String upstreamUrl,
    required int chunkIndex,
    required int start,
    required int end,
    required int expectedLen,
    required File targetFile,
  }) async {
    final client = _httpClient;
    if (client == null) return null;

    final dir = _chunksDir(safeKey);
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    final tmp = File('${targetFile.path}.tmp');
    IOSink? sink;
    try {
      final req = await client.getUrl(Uri.parse(upstreamUrl));
      req.followRedirects = true;
      req.headers.set(HttpHeaders.rangeHeader, 'bytes=$start-$end');
      final res = await req.close().timeout(const Duration(seconds: 15));
      if (res.statusCode != HttpStatus.partialContent && res.statusCode != HttpStatus.ok) {
        await res.drain<void>();
        return null;
      }

      sink = tmp.openWrite(mode: FileMode.write);
      int written = 0;
      await for (final data in res) {
        sink.add(data);
        written += data.length;
      }
      await sink.flush();
      await sink.close();
      sink = null;

      if (written < expectedLen) {
        if (await tmp.exists()) await tmp.delete();
        return null;
      }
      if (await targetFile.exists()) await targetFile.delete();
      await tmp.rename(targetFile.path);
      _chunksSinceEvict++;
      final now = DateTime.now();
      if (_chunksSinceEvict >= 8 || now.difference(_lastEvictAt).inSeconds >= 30) {
        _chunksSinceEvict = 0;
        _lastEvictAt = now;
        unawaited(_onCacheCommitted?.call());
      }
      return targetFile;
    } catch (_) {
      try {
        await sink?.close();
      } catch (_) {}
      try {
        if (await tmp.exists()) await tmp.delete();
      } catch (_) {}
      return null;
    }
  }

  (int, int)? _parseRange(String? header, int totalBytes) {
    if (header == null || header.isEmpty) {
      return (0, totalBytes - 1);
    }
    final m = RegExp(r'bytes=(\d*)-(\d*)', caseSensitive: false).firstMatch(header);
    if (m == null) return (0, totalBytes - 1);
    final sStr = m.group(1) ?? '';
    final eStr = m.group(2) ?? '';
    int start;
    int end;
    if (sStr.isEmpty && eStr.isNotEmpty) {
      final suffix = int.tryParse(eStr) ?? 0;
      start = (totalBytes - suffix).clamp(0, totalBytes - 1);
      end = totalBytes - 1;
    } else {
      start = int.tryParse(sStr) ?? 0;
      end = eStr.isEmpty ? (totalBytes - 1) : (int.tryParse(eStr) ?? (totalBytes - 1));
    }
    if (start < 0 || start >= totalBytes) return null;
    end = end.clamp(start, totalBytes - 1);
    return (start, end);
  }

  Future<void> _handleRequest(HttpRequest req) async {
    final res = req.response;
    try {
      final segments = req.uri.pathSegments;
      if (segments.length != 2 || segments[0] != 's') {
        res.statusCode = HttpStatus.notFound;
        await res.close();
        return;
      }
      final safeKey = segments[1];
      final upstreamUrl = _registeredUrls[safeKey];
      if (upstreamUrl == null || _httpClient == null) {
        res.statusCode = HttpStatus.notFound;
        await res.close();
        return;
      }

      final meta = await _resolveMeta(safeKey, upstreamUrl);
      if (meta == null) {
        // Fallback: direct redirect if metadata probe fails
        res.statusCode = HttpStatus.found;
        res.headers.set(HttpHeaders.locationHeader, upstreamUrl);
        await res.close();
        return;
      }

      final rangeHeader = req.headers.value(HttpHeaders.rangeHeader);
      final isRangeReq = rangeHeader != null && rangeHeader.isNotEmpty;
      final parsedRange = _parseRange(rangeHeader, meta.totalBytes);
      if (parsedRange == null) {
        res.statusCode = HttpStatus.requestedRangeNotSatisfiable;
        res.headers.set(HttpHeaders.contentRangeHeader, 'bytes */${meta.totalBytes}');
        await res.close();
        return;
      }

      final reqStart = parsedRange.$1;
      final reqEnd = parsedRange.$2;
      final responseLen = reqEnd - reqStart + 1;

      res.bufferOutput = false;
      res.statusCode = isRangeReq ? HttpStatus.partialContent : HttpStatus.ok;
      res.headers.set(HttpHeaders.contentTypeHeader, meta.contentType);
      res.headers.set(HttpHeaders.acceptRangesHeader, 'bytes');
      if (isRangeReq) {
        res.headers.set(
          HttpHeaders.contentRangeHeader,
          'bytes $reqStart-$reqEnd/${meta.totalBytes}',
        );
      }
      res.contentLength = responseLen;

      if (req.method == 'HEAD') {
        await res.close();
        return;
      }

      int cursor = reqStart;
      while (cursor <= reqEnd) {
        final chunkIndex = cursor ~/ _chunkSize;
        final chunkStart = chunkIndex * _chunkSize;
        final sliceStart = cursor - chunkStart;
        final chunkEnd = (chunkStart + _chunkSize - 1) >= meta.totalBytes
            ? (meta.totalBytes - 1)
            : (chunkStart + _chunkSize - 1);
        final sliceEnd = (reqEnd < chunkEnd ? reqEnd : chunkEnd) - chunkStart;

        final chunkFile = await _ensureChunk(
          safeKey: safeKey,
          upstreamUrl: upstreamUrl,
          chunkIndex: chunkIndex,
          totalBytes: meta.totalBytes,
        );
        if (chunkFile == null) break;

        try {
          await for (final bytes in chunkFile.openRead(sliceStart, sliceEnd + 1)) {
            res.add(bytes);
            // Strict TCP backpressure: pauses right here when ExoPlayer/AVPlayer's 10–45s
            // buffer is full, so we NEVER fetch ahead or waste user bandwidth!
            await res.flush();
          }
        } catch (_) {
          // Player disconnected (paused, scrubbed, skipped, or closed) — stop immediately!
          return;
        }
        cursor = chunkStart + sliceEnd + 1;
      }

      try {
        await res.close();
      } catch (_) {}
    } catch (_) {
      try {
        res.statusCode = HttpStatus.badGateway;
        await res.close();
      } catch (_) {}
    }
  }

  @override
  Future<void> dispose() async {
    _httpClient?.close(force: true);
    await _server?.close(force: true);
    _server = null;
    _httpClient = null;
  }
}

StreamCacheProxy createPlatformProxy() => _IoStreamCacheProxy();
