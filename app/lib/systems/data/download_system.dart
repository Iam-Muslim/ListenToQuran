import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';
import '../../core/models.dart';
import '../storage/file_store.dart';
import '../platform/diagnostics.dart';

typedef WifiOnlyReader = bool Function();
typedef ConnectivityReader = Future<List<ConnectivityResult>> Function();
typedef PendingBatchReader = (String, List<PlaybackTrack>)? Function();
typedef PendingBatchWriter = Future<void> Function(
  String? reciterSlug,
  List<PlaybackTrack> tracks,
);
typedef TrackTimingPrefetcher = Future<void> Function(PlaybackTrack track);
typedef ReciterTimingDeleter = Future<void> Function(String reciterSlug);

class BatchDownloadProgress {
  final String reciterSlug;
  final int completed;
  final int total;
  final bool pausedForWifi;

  const BatchDownloadProgress({
    required this.reciterSlug,
    required this.completed,
    required this.total,
    this.pausedForWifi = false,
  });

  double get fraction => total == 0 ? 0 : completed / total;
}

/// Production-grade Resumable HTTP 206 Download System.
/// - Detects real audio extension from HTTP Content-Type / redirect URL (zero guessed extensions!)
/// - Streams directly to `.part` via IOSink (zero RAM buffering)
/// - Verifies `writtenBytes >= expectedTotalBytes` before atomic commit
/// - Always downloads fast-start M4A by default, falling back to refined FLAC / FLAC only if M4A is missing or fails
class DownloadSystem extends ChangeNotifier {
  static const int _maxConcurrentBatch = 2;

  final FileStore _store;
  final http.Client _client;
  final WifiOnlyReader? _readWifiOnly;
  final ConnectivityReader _readConnectivity;
  final PendingBatchReader? _readPendingBatch;
  final PendingBatchWriter? _writePendingBatch;
  final TrackTimingPrefetcher? _prefetchTiming;
  final ReciterTimingDeleter? _deleteReciterTimings;
  final LogSystem? _log;
  final Duration _baseRetryDelay;

  final Set<String> _downloadedKeys = {};
  final Map<String, double> _activeProgress = {};
  final Set<String> _cancelledKeys = {};
  BatchDownloadProgress? _batchProgress;
  bool _cancelBatchRequested = false;
  bool _batchRunning = false;
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  bool _disposed = false;

  DownloadSystem({
    required FileStore store,
    http.Client? client,
    WifiOnlyReader? readWifiOnly,
    ConnectivityReader? readConnectivity,
    PendingBatchReader? readPendingBatch,
    PendingBatchWriter? writePendingBatch,
    TrackTimingPrefetcher? prefetchTiming,
    ReciterTimingDeleter? deleteReciterTimings,
    LogSystem? log,
    Duration baseRetryDelay = const Duration(milliseconds: 600),
  })  : _store = store,
        _client = client ?? http.Client(),
        _readWifiOnly = readWifiOnly,
        _readConnectivity = readConnectivity ?? (() => Connectivity().checkConnectivity()),
        _readPendingBatch = readPendingBatch,
        _writePendingBatch = writePendingBatch,
        _prefetchTiming = prefetchTiming,
        _deleteReciterTimings = deleteReciterTimings,
        _log = log,
        _baseRetryDelay = baseRetryDelay;

  bool get supportsOfflineStorage => _store.supportsLocalFiles;
  BatchDownloadProgress? get batchProgress => _batchProgress;

  Future<void> init() async {
    if (!_store.supportsLocalFiles) return;
    final keys = await _store.listCompletedKeys();
    _downloadedKeys
      ..clear()
      ..addAll(keys);
    _notify();

    try {
      _connSub = Connectivity().onConnectivityChanged.listen((results) {
        if (_isWifiOrWired(results) &&
            _batchProgress?.pausedForWifi == true &&
            !_batchRunning) {
          unawaited(resumePendingBatchIfAny());
        }
      });
    } catch (_) {}

    unawaited(resumePendingBatchIfAny());
  }

  bool isDownloaded(String saveKey) => _downloadedKeys.contains(saveKey);
  double? progressFor(String saveKey) => _activeProgress[saveKey];

  bool _isWifiOrWired(List<ConnectivityResult> results) =>
      results.contains(ConnectivityResult.wifi) ||
      results.contains(ConnectivityResult.ethernet);

  Future<bool> _canDownloadNow() async {
    if (_readWifiOnly?.call() != true) return true;
    try {
      final results = await _readConnectivity();
      return _isWifiOrWired(results);
    } catch (_) {
      return true;
    }
  }

  void cancelTrack(String saveKey) {
    _cancelledKeys.add(saveKey);
  }

  Future<bool> downloadTrack(PlaybackTrack track) async {
    final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
    final primaryUrl = track.resolveAudioUrl(
      useFallback: false,
      iosNativeOnly: isIos,
    );
    final fallbackUrl = track.resolveAudioUrl(
      useFallback: true,
      iosNativeOnly: isIos,
    );

    if (!_store.supportsLocalFiles) {
      final uri = Uri.tryParse(primaryUrl);
      if (uri == null) return false;
      return launchUrl(uri, mode: LaunchMode.externalApplication);
    }

    final key = track.saveKey;
    if (_downloadedKeys.contains(key)) return true;
    if (_activeProgress.containsKey(key)) return false;

    if (!await _canDownloadNow()) {
      _log?.info('DL', 'Blocked ${track.saveKey}: Wi-Fi-only policy active');
      return false;
    }

    _cancelledKeys.remove(key);
    _activeProgress[key] = 0.0;
    _notify();

    var currentUrl = primaryUrl;
    var switchedToFallback = false;

    try {
      for (int attempt = 0; attempt < 4; attempt++) {
        if (_cancelledKeys.contains(key)) return false;
        if (!await _canDownloadNow()) return false;

        final existing = await _store.getPartialSize(key);
        final uri = Uri.parse(currentUrl);
        final req = http.Request('GET', uri);
        if (existing > 0) {
          req.headers['Range'] = 'bytes=$existing-';
        }

        try {
          final streamed =
              await _client.send(req).timeout(const Duration(seconds: 20));

          final contentType = (streamed.headers['content-type'] ?? '').toLowerCase();
          final resolvedUri = streamed.request?.url ?? uri;
          final detectedExt = FileStore.detectExtension(
            contentType: streamed.headers['content-type'],
            contentDisposition: streamed.headers['content-disposition'],
            resolvedUri: resolvedUri,
          );

          if (streamed.statusCode == 416 && existing > 0) {
            unawaited(streamed.stream.drain<void>().catchError((_) {}));
            final cr = streamed.headers['content-range'] ?? '';
            final slash = cr.lastIndexOf('/');
            final remoteTotal =
                slash >= 0 ? (int.tryParse(cr.substring(slash + 1).trim()) ?? 0) : 0;
            if (remoteTotal > 0 && existing != remoteTotal) {
              _log?.warn('DL', 'Stale .part ($existing != $remoteTotal) for $key; restarting');
              await _store.deleteAllForKey(key);
              continue;
            }
            final extFromUrl = FileStore.detectExtension(resolvedUri: resolvedUri);
            await _store.commitPartial(key, extension: extFromUrl);
            _downloadedKeys.add(key);
            await _prefetchTimingSafe(track);
            return true;
          }

          if (streamed.statusCode != 200 && streamed.statusCode != 206) {
            unawaited(streamed.stream.drain<void>().catchError((_) {}));
            if (streamed.statusCode >= 400 && streamed.statusCode < 500) {
              if (!switchedToFallback && fallbackUrl.isNotEmpty && fallbackUrl != currentUrl) {
                _log?.warn('DL', 'HTTP ${streamed.statusCode} on M4A for $key; falling back to $fallbackUrl');
                switchedToFallback = true;
                currentUrl = fallbackUrl;
                await _store.deleteAllForKey(key);
                continue;
              }
              _log?.error('DL', 'HTTP ${streamed.statusCode} for $key');
              return false;
            }
            throw Exception('HTTP ${streamed.statusCode}');
          }

          if (contentType.contains('text/html')) {
            unawaited(streamed.stream.drain<void>().catchError((_) {}));
            if (!switchedToFallback && fallbackUrl.isNotEmpty && fallbackUrl != currentUrl) {
              _log?.warn('DL', 'Unexpected HTML response on primary URL for $key; falling back to $fallbackUrl');
              switchedToFallback = true;
              currentUrl = fallbackUrl;
              await _store.deleteAllForKey(key);
              continue;
            }
            throw Exception('Unexpected HTML response instead of audio');
          }

          final isResume = streamed.statusCode == 206 && existing > 0;
          final contentLen = streamed.contentLength ?? 0;
          final totalBytes =
              contentLen > 0 ? (isResume ? existing + contentLen : contentLen) : 0;

          DateTime lastProgressNotify = DateTime.fromMillisecondsSinceEpoch(0);
          double lastProgressValue = -1.0;
          final finalWritten = await _store.writePartialStream(
            key,
            streamed.stream,
            append: isResume,
            initialBytes: existing,
            isCancelled: () => _cancelledKeys.contains(key),
            onBytesWritten: (written) {
              if (totalBytes > 0) {
                final frac = (written / totalBytes).clamp(0.0, 1.0);
                _activeProgress[key] = frac;
                final now = DateTime.now();
                if (now.difference(lastProgressNotify).inMilliseconds >= 150 ||
                    (frac - lastProgressValue) >= 0.02 ||
                    frac >= 1.0) {
                  lastProgressNotify = now;
                  lastProgressValue = frac;
                  _notify();
                }
              }
            },
          );

          if (finalWritten <= 0) {
            throw Exception('Empty audio response (0 bytes)');
          }
          if (totalBytes > 0 && finalWritten < totalBytes) {
            throw Exception('Truncated transfer ($finalWritten/$totalBytes bytes)');
          }

          await _store.commitPartial(key, extension: detectedExt);
          _downloadedKeys.add(key);
          await _prefetchTimingSafe(track);
          _log?.info('DL', 'Saved $key$detectedExt ($finalWritten bytes)');
          return true;
        } catch (e) {
          if (_cancelledKeys.contains(key)) return false;
          _log?.warn('DL', 'Retry ${attempt + 1}/4 for $key: $e');
          if (attempt < 3) {
            await Future<void>.delayed(_baseRetryDelay * (1 << attempt));
          } else {
            return false;
          }
        }
      }
      return false;
    } finally {
      _activeProgress.remove(key);
      _cancelledKeys.remove(key);
      _notify();
    }
  }

  Future<void> downloadReciterAll(
    String reciterSlug,
    List<PlaybackTrack> tracks,
  ) async {
    if (!_store.supportsLocalFiles || tracks.isEmpty || _batchRunning) return;
    if (tracks.every((t) => _downloadedKeys.contains(t.saveKey))) return;
    await _writePendingBatch?.call(reciterSlug, tracks);
    await _runBatch(reciterSlug, tracks);
  }

  Future<void> resumePendingBatchIfAny() async {
    if (!_store.supportsLocalFiles || _batchRunning) return;
    final pending = _readPendingBatch?.call();
    if (pending == null || pending.$2.isEmpty) return;
    await _runBatch(pending.$1, pending.$2);
  }

  Future<void> _runBatch(String reciterSlug, List<PlaybackTrack> tracks) async {
    _batchRunning = true;
    _cancelBatchRequested = false;

    int done = tracks.where((t) => _downloadedKeys.contains(t.saveKey)).length;
    final pending = tracks
        .where((t) => !_downloadedKeys.contains(t.saveKey))
        .toList();
    bool pausedForWifi = false;
    int cursor = 0;

    _batchProgress = BatchDownloadProgress(
      reciterSlug: reciterSlug,
      completed: done,
      total: tracks.length,
    );
    _notify();

    Future<void> worker() async {
      while (true) {
        if (_cancelBatchRequested || pausedForWifi) return;
        if (cursor >= pending.length) return;
        final track = pending[cursor++];

        if (!await _canDownloadNow()) {
          pausedForWifi = true;
          return;
        }

        final ok = await downloadTrack(track);
        if (_cancelBatchRequested || pausedForWifi) return;
        if (ok) done++;
        _batchProgress = BatchDownloadProgress(
          reciterSlug: reciterSlug,
          completed: done,
          total: tracks.length,
        );
        _notify();
      }
    }

    try {
      final workers = List.generate(
        _maxConcurrentBatch.clamp(1, pending.isEmpty ? 1 : pending.length),
        (_) => worker(),
      );
      await Future.wait(workers);

      if (pausedForWifi && !_cancelBatchRequested) {
        _batchProgress = BatchDownloadProgress(
          reciterSlug: reciterSlug,
          completed: done,
          total: tracks.length,
          pausedForWifi: true,
        );
        _notify();
        return;
      }

      await _writePendingBatch?.call(null, const []);
      _batchProgress = null;
    } finally {
      if (_cancelBatchRequested) {
        _batchProgress = null;
      }
      _batchRunning = false;
      _cancelBatchRequested = false;
      _notify();
    }
  }

  void cancelBatchDownload() {
    _cancelBatchRequested = true;
    for (final key in _activeProgress.keys.toList()) {
      _cancelledKeys.add(key);
    }
    unawaited(_writePendingBatch?.call(null, const []));
    _batchProgress = null;
    _notify();
  }

  int downloadedCountForReciter(String reciterSlug) {
    final prefix = '${reciterSlug}_';
    int count = 0;
    for (final k in _downloadedKeys) {
      if (k.startsWith(prefix)) count++;
    }
    return count;
  }

  Future<int> deleteReciterDownloads(String reciterSlug) async {
    final prefix = '${reciterSlug}_';
    final matching = _downloadedKeys.where((k) => k.startsWith(prefix)).toList();
    if (matching.isEmpty) return 0;
    for (final key in matching) {
      await _store.deleteAllForKey(key);
      _downloadedKeys.remove(key);
    }
    await _deleteReciterTimings?.call(reciterSlug);
    _notify();
    return matching.length;
  }

  Future<void> deleteDownload(String saveKey) async {
    await _store.deleteAllForKey(saveKey);
    _downloadedKeys.remove(saveKey);
    _notify();
  }

  int get totalDownloadedCount => _downloadedKeys.length;

  Future<int> getOfflineBytes() => _store.getOfflineBytes();
  Future<int> getTimingCacheBytes() => _store.getTimingCacheBytes();

  Future<void> deleteAllDownloads() async {
    cancelBatchDownload();
    await _store.clearAllOfflineFiles();
    _downloadedKeys.clear();
    _notify();
  }

  Future<void> clearTimingCache() async {
    await _store.clearAllTimings();
  }


  Future<void> _prefetchTimingSafe(PlaybackTrack track) async {
    if (_prefetchTiming == null || track.timingBaseUrl.trim().isEmpty) return;
    try {
      await _prefetchTiming(track);
    } catch (e) {
      _log?.warn('DL', 'Timing prefetch skipped for ${track.saveKey}: $e');
    }
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _connSub?.cancel();
    cancelBatchDownload();
    _client.close();
    super.dispose();
  }
}
