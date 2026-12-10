import 'dart:async';
import 'package:audio_session/audio_session.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:just_audio/just_audio.dart';
import '../../core/models.dart';
import 'audio_source_factory.dart';
import '../platform/diagnostics.dart';
import '../platform/notification_permission.dart';
import 'queue_system.dart';

typedef PathResolver = Future<String?> Function(String saveKey);
typedef CorruptFileEvictor = Future<void> Function(String saveKey);
typedef PositionSaver = Future<void> Function(String saveKey, int positionMs);
typedef PositionReader = int Function(String saveKey);
typedef SessionSaver = Future<void> Function(PlaybackSessionSnapshot snapshot);
typedef SessionReader = PlaybackSessionSnapshot? Function();
typedef RecentTrackRecorder = Future<void> Function(PlaybackTrack track);
typedef AudioTimingPrefetcher = Future<void> Function(PlaybackTrack track);
typedef AudioStreamUrlResolver = Future<String> Function(String rawUrl);
typedef AudioStreamUrlPeeker = String? Function(String rawUrl);
typedef AudioStreamUrlInvalidator = void Function(String rawUrl);

/// Isolated Zero-DSP Audio Engine (modeled directly on Musify & Finamp).
/// - Streams natively via ExoPlayer / AVPlayer / libmpv (`AudioSource.uri`) with ZERO
///   custom HTTP proxy for instant startup and instant seeking on big surahs.
/// - Plays cached/downloaded tracks directly via `AudioSource.file` (0ms, 100% offline).
/// - Quietly triggers decoupled background caching only after 3s of smooth playback,
///   cancelling immediately if the player buffers or switches tracks.
class AudioSystem extends ChangeNotifier {
  final AudioPlayer _player;
  final QueueSystem _queueSystem;
  final PathResolver? _resolveCompletedPath;
  final CorruptFileEvictor? _evictCorruptLocal;
  final PositionSaver? _savePosition;
  final PositionReader? _readPosition;
  final SessionSaver? _saveSession;
  final SessionReader? _readSession;
  final RecentTrackRecorder? _recordRecent;
  final AudioTimingPrefetcher? _prefetchTiming;
  final AudioStreamUrlResolver? _resolveStreamUrl;
  final AudioStreamUrlPeeker? _peekStreamUrl;
  final AudioStreamUrlInvalidator? _invalidateStreamUrl;
  final LogSystem? _log;

  PlaybackStatus _status = PlaybackStatus.idle;
  bool _isPlayingOffline = false;
  bool _isMuted = false;
  final ValueNotifier<Duration> positionListenable = ValueNotifier<Duration>(Duration.zero);
  final ValueNotifier<int> wordPositionMsListenable = ValueNotifier<int>(0);
  StreamSubscription<Duration>? _highFreqPosSub;
  int _wordTrackingRefCount = 0;
  final ValueNotifier<Duration?> sleepRemainingListenable = ValueNotifier<Duration?>(null);
  final ValueNotifier<int> playbackErrorListenable = ValueNotifier<int>(0);
  Duration _position = Duration.zero;
  int _lastNotifiedSec = -1;
  Duration _duration = Duration.zero;
  Duration _bufferedPosition = Duration.zero;

  /// Preserves the exact playback position across slow-network reloads & internet cuts
  /// so a transient 0:00 tick from ExoPlayer can NEVER reset a mid-surah position.
  Duration? _pinnedResumePosition;

  String? _activeRawStreamUrl;
  PlaybackTrack? _pendingTimingTrack;
  bool _warmedNextRedirect = false;
  int _activePlayerIndex = 0;
  PlaybackTrack? _preloadedNextTrack;
  bool _preloadedNextIsOffline = false;
  String? _preloadedNextRawUrl;
  bool _isPreloadingNext = false;

  DateTime? _sleepTarget;
  bool _stopAfterCurrentSurah = false;
  Timer? _sleepTicker;

  bool _wantsToPlay = false;
  bool _handlingCompletion = false;
  bool _isLoadingSource = false;
  bool _isHandlingError = false;
  int _loadGeneration = 0;
  int _reconnectAttempts = 0;
  Timer? _reconnectTimer;
  Timer? _sessionSaveTimer;
  DateTime _lastSavedAt = DateTime.fromMillisecondsSinceEpoch(0);
  bool _disposed = false;

  late final StreamSubscription<PlayerState> _stateSub;
  late final StreamSubscription<Duration> _posSub;
  late final StreamSubscription<Duration?> _durSub;
  late final StreamSubscription<Duration> _bufSub;
  late final StreamSubscription<PlayerException> _errSub;
  late final StreamSubscription<int?> _idxSub;
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  AudioSession? _audioSession;
  bool _isDucked = false;
  bool _wasPlayingBeforeInterruption = false;
  StreamSubscription<AudioInterruptionEvent>? _interruptSub;
  StreamSubscription<void>? _noisySub;

  factory AudioSystem({
    AudioPlayer? player,
    QueueSystem? queueSystem,
    PathResolver? resolveCompletedPath,
    CorruptFileEvictor? evictCorruptLocal,
    PositionSaver? savePosition,
    PositionReader? readPosition,
    SessionSaver? saveSession,
    SessionReader? readSession,
    RecentTrackRecorder? recordRecent,
    AudioTimingPrefetcher? prefetchTiming,
    AudioStreamUrlResolver? resolveStreamUrl,
    AudioStreamUrlPeeker? peekStreamUrl,
    AudioStreamUrlInvalidator? invalidateStreamUrl,
    LogSystem? log,
  }) {
    final isAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    final isApple = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.iOS ||
            defaultTargetPlatform == TargetPlatform.macOS);
    // Exact Musify / ExoPlayer fast-start load control: starts in ~500ms, 60s forward buffer.
    final effectivePlayer = player ??
        AudioPlayer(
          handleInterruptions: false,
          useProxyForRequestHeaders: false,
          maxSkipsOnError: 0,
          audioLoadConfiguration: (isAndroid || isApple)
              ? const AudioLoadConfiguration(
                  androidLoadControl: AndroidLoadControl(
                    minBufferDuration: Duration(seconds: 15),
                    maxBufferDuration: Duration(seconds: 60),
                    bufferForPlaybackDuration: Duration(milliseconds: 500),
                    bufferForPlaybackAfterRebufferDuration: Duration(milliseconds: 500),
                  ),
                  darwinLoadControl: DarwinLoadControl(
                    automaticallyWaitsToMinimizeStalling: true,
                    preferredForwardBufferDuration: Duration(seconds: 15),
                  ),
                )
              : null,
        );
    return AudioSystem._(
      player: effectivePlayer,
      queueSystem: queueSystem,
      resolveCompletedPath: resolveCompletedPath,
      evictCorruptLocal: evictCorruptLocal,
      savePosition: savePosition,
      readPosition: readPosition,
      saveSession: saveSession,
      readSession: readSession,
      recordRecent: recordRecent,
      prefetchTiming: prefetchTiming,
      resolveStreamUrl: resolveStreamUrl,
      peekStreamUrl: peekStreamUrl,
      invalidateStreamUrl: invalidateStreamUrl,
      log: log,
    );
  }

  AudioSystem._({
    required AudioPlayer player,
    QueueSystem? queueSystem,
    PathResolver? resolveCompletedPath,
    CorruptFileEvictor? evictCorruptLocal,
    PositionSaver? savePosition,
    PositionReader? readPosition,
    SessionSaver? saveSession,
    SessionReader? readSession,
    RecentTrackRecorder? recordRecent,
    AudioTimingPrefetcher? prefetchTiming,
    AudioStreamUrlResolver? resolveStreamUrl,
    AudioStreamUrlPeeker? peekStreamUrl,
    AudioStreamUrlInvalidator? invalidateStreamUrl,
    LogSystem? log,
  })  : _player = player,
        _queueSystem = queueSystem ?? QueueSystem(),
        _resolveCompletedPath = resolveCompletedPath,
        _evictCorruptLocal = evictCorruptLocal,
        _savePosition = savePosition,
        _readPosition = readPosition,
        _saveSession = saveSession,
        _readSession = readSession,
        _recordRecent = recordRecent,
        _prefetchTiming = prefetchTiming,
        _resolveStreamUrl = resolveStreamUrl,
        _peekStreamUrl = peekStreamUrl,
        _invalidateStreamUrl = invalidateStreamUrl,
        _log = log {
    _queueSystem.addListener(_notify);
    _stateSub = _player.playerStateStream.listen(_onPlayerState);
    _posSub = _player.positionStream.listen(_onPosition);
    _durSub = _player.durationStream.listen((dur) {
      if (_disposed || _isLoadingSource) return;
      if (dur != null && dur > Duration.zero && dur != _duration) {
        _duration = dur;
        _persistSession();
        _notify();
      }
    });
    _bufSub = _player.bufferedPositionStream.listen((buf) {
      if (_disposed || _isLoadingSource) return;
      _bufferedPosition = buf;
    });
    _errSub = _player.errorStream.listen((err) {
      if (_disposed || _isLoadingSource) return;
      _handlePlaybackError(err, expectedGen: _loadGeneration);
    });
    _idxSub = _player.currentIndexStream.listen(_onPlayerIndexChanged);
  }

  void restoreLastSessionSync() {
    _restoreLastSession();
  }

  /// Quietly pre-resolves the restored session track's CDN redirect after Frame 1
  /// (only when not already downloaded/cached and not on iOS) so tapping Play is 0-redirect instant.
  Future<void> warmCurrentTrackRedirect() async {
    final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
    final track = currentTrack;
    if (_disposed || isIos || track == null || _resolveStreamUrl == null) return;
    final targetUrl = track.resolveAudioUrl(useFallback: false, iosNativeOnly: false);
    final offlinePath = await (_resolveCompletedPath?.call(track.saveKey) ?? Future<String?>.value(null));
    if (_disposed || offlinePath != null) return;
    await _resolveStreamUrl(targetUrl).catchError((_) => targetUrl);
  }

  Future<void> initHardware() async {
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      try {
        await _player.setAndroidAudioAttributes(
          const AndroidAudioAttributes(
            contentType: AndroidAudioContentType.music,
            usage: AndroidAudioUsage.media,
          ),
        );
      } catch (_) {}
    }

    try {
      await _player.setLoopMode(LoopMode.off);
    } catch (_) {}

    try {
      final session = await AudioSession.instance;
      _audioSession = session;
      await session.configure(const AudioSessionConfiguration.music());
      _noisySub = session.becomingNoisyEventStream.listen((_) {
        if (!_disposed && isPlaying) unawaited(pause());
      });
      _interruptSub = session.interruptionEventStream.listen((event) {
        if (_disposed) return;
        if (event.begin) {
          switch (event.type) {
            case AudioInterruptionType.duck:
              _isDucked = true;
              if (!_isMuted) unawaited(_player.setVolume(0.30));
            case AudioInterruptionType.pause:
              _wasPlayingBeforeInterruption = isPlaying;
              if (_wasPlayingBeforeInterruption) unawaited(pause());
            case AudioInterruptionType.unknown:
              _wasPlayingBeforeInterruption = false;
              if (isPlaying) unawaited(pause());
          }
        } else {
          switch (event.type) {
            case AudioInterruptionType.duck:
              _isDucked = false;
              if (!_isMuted) unawaited(_player.setVolume(1.0));
            case AudioInterruptionType.pause:
              final shouldResume = _wasPlayingBeforeInterruption;
              _wasPlayingBeforeInterruption = false;
              if (shouldResume && !_disposed) unawaited(play());
            case AudioInterruptionType.unknown:
              _wasPlayingBeforeInterruption = false;
          }
        }
      });
    } catch (_) {}

    try {
      _connSub = Connectivity().onConnectivityChanged.listen((results) {
        if (_disposed || _isLoadingSource) return;
        final hasNet = results.any((r) => r != ConnectivityResult.none);
        if (hasNet &&
            (_status == PlaybackStatus.reconnecting ||
                _status == PlaybackStatus.error) &&
            currentTrack != null &&
            _wantsToPlay) {
          final resumeAt = _pinnedResumePosition ?? _position;
          _log?.info('AUDIO', 'Connectivity restored — resuming at ${resumeAt.inSeconds}s');
          _reconnectTimer?.cancel();
          _reconnectAttempts = 0;
          _isHandlingError = false;
          unawaited(_loadCurrent(resumeFrom: resumeAt, autoPlay: true));
        }
      });
    } catch (_) {}
  }

  void _restoreLastSession() {
    final snap = _readSession?.call();
    if (snap == null || snap.queue.isEmpty) return;
    _queueSystem.restore(
      items: snap.queue,
      currentIndex: snap.currentIndex,
      repeatMode: snap.repeatMode,
    );
    _wantsToPlay = false;

    final track = currentTrack;
    if (track == null) return;
    final savedMs = _readPosition?.call(track.saveKey) ?? 0;
    _position = Duration(milliseconds: savedMs);
    positionListenable.value = _position;
    _duration = Duration(milliseconds: snap.durationMs);
    _status = PlaybackStatus.paused;
    _notify();
    _log?.info('AUDIO', 'Restored last session: ${track.saveKey} @ ${savedMs}ms');
  }

  List<PlaybackTrack> get queue => _queueSystem.tracks;
  int get currentIndex => _queueSystem.currentIndex;
  PlaybackTrack? get currentTrack => _queueSystem.currentTrack;
  PlaybackRepeatMode get repeatMode => _queueSystem.repeatMode;
  bool get hasNext => _queueSystem.hasNext;
  bool get hasPrevious => _queueSystem.hasPrevious;

  PlaybackStatus get status => _status;
  bool get hasActiveSession => _player.audioSource != null;
  bool get isPlaying => _status == PlaybackStatus.playing;
  bool get isBuffering =>
      _status == PlaybackStatus.loading ||
      _status == PlaybackStatus.buffering ||
      _status == PlaybackStatus.reconnecting;
  bool get isPlayingOffline => _isPlayingOffline;
  Duration get position => _position;
  Duration get duration => _duration;
  Duration get bufferedPosition => _bufferedPosition;
  bool get stopAfterCurrentSurah => _stopAfterCurrentSurah;
  Duration? get sleepRemaining {
    if (_sleepTarget == null) return null;
    final rem = _sleepTarget!.difference(DateTime.now());
    return rem.isNegative ? Duration.zero : rem;
  }

  void _triggerDeferredTimingPrefetch() {
    final track = _pendingTimingTrack;
    if (track == null || _prefetchTiming == null) return;
    _pendingTimingTrack = null;
    unawaited(_prefetchTiming(track).catchError((_) {}));
  }

  void _warmNextTrackRedirect() {
    final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
    if (_warmedNextRedirect || isIos || _resolveStreamUrl == null) return;
    final nextTrack = _peekNextTrackForPreload();
    if (nextTrack == null) return;
    _warmedNextRedirect = true;
    final nextUrl = nextTrack.resolveAudioUrl(
      useFallback: false,
      iosNativeOnly: false,
    );
    unawaited(() async {
      final offlinePath = await (_resolveCompletedPath?.call(nextTrack.saveKey) ??
          Future<String?>.value(null));
      if (_disposed || offlinePath != null) return;
      await _resolveStreamUrl(nextUrl).catchError((_) => nextUrl);
    }());
  }

  void _resetPreloadState() {
    _preloadedNextTrack = null;
    _preloadedNextIsOffline = false;
    _preloadedNextRawUrl = null;
    _isPreloadingNext = false;
  }

  PlaybackTrack? _peekNextTrackForPreload() {
    if (_stopAfterCurrentSurah || repeatMode == PlaybackRepeatMode.one) return null;
    final tracks = _queueSystem.tracks;
    if (tracks.length < 2) return null;
    final idx = _queueSystem.currentIndex;
    if (idx + 1 < tracks.length) return tracks[idx + 1];
    if (repeatMode == PlaybackRepeatMode.all) return tracks.first;
    return null;
  }

  Future<void> _dropPreloadedNext() async {
    final hadPreloaded = _preloadedNextTrack != null;
    _resetPreloadState();
    if (!hadPreloaded || _disposed || _isLoadingSource) return;
    final targetIdx = _activePlayerIndex + 1;
    if (_player.sequence.length > targetIdx) {
      try {
        await _player.removeAudioSourceAt(targetIdx);
      } catch (_) {}
    }
  }

  /// Bandwidth-safe gapless pre-buffering (Spotify / Finamp pattern):
  /// Appends the next surah ONLY during the final 15 seconds of the current surah,
  /// so ExoPlayer/AVPlayer pre-buffers just a few seconds (~150-300 KB) for a 0ms
  /// transition without wasting data if the user skips early.
  void _maybePreloadNextTrack(Duration pos) {
    if (_disposed ||
        _isLoadingSource ||
        _isPreloadingNext ||
        _preloadedNextTrack != null ||
        _status != PlaybackStatus.playing ||
        !_wantsToPlay ||
        _duration <= Duration.zero ||
        pos < const Duration(seconds: 2)) {
      return;
    }
    final remaining = _duration - pos;
    if (remaining > const Duration(seconds: 15)) return;
    final nextTrack = _peekNextTrackForPreload();
    if (nextTrack == null) return;
    unawaited(_preloadNextTrack(nextTrack, expectedGen: _loadGeneration));
  }

  Future<void> _preloadNextTrack(
    PlaybackTrack nextTrack, {
    required int expectedGen,
  }) async {
    _isPreloadingNext = true;
    try {
      final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
      final targetUrl = nextTrack.resolveAudioUrl(
        useFallback: false,
        iosNativeOnly: isIos,
      );
      final offlinePath = await (_resolveCompletedPath?.call(nextTrack.saveKey) ??
          Future<String?>.value(null));
      if (expectedGen != _loadGeneration || _disposed || _isLoadingSource) return;

      String effectiveUrl = targetUrl;
      if (offlinePath == null && !isIos && _resolveStreamUrl != null) {
        effectiveUrl = await _resolveStreamUrl(targetUrl);
        if (expectedGen != _loadGeneration || _disposed || _isLoadingSource) return;
      }

      if (_peekNextTrackForPreload()?.saveKey != nextTrack.saveKey) return;

      final resolved = buildPlatformAudioSource(
        streamUrl: effectiveUrl,
        completedLocalPath: offlinePath,
      );

      await _player.addAudioSource(resolved.source);
      if (expectedGen != _loadGeneration ||
          _disposed ||
          _isLoadingSource ||
          _peekNextTrackForPreload()?.saveKey != nextTrack.saveKey) {
        final appendedIdx = _activePlayerIndex + 1;
        if (_player.sequence.length > appendedIdx) {
          try {
            await _player.removeAudioSourceAt(appendedIdx);
          } catch (_) {}
        }
        return;
      }

      _preloadedNextTrack = nextTrack;
      _preloadedNextIsOffline = resolved.isOfflineFile;
      _preloadedNextRawUrl = offlinePath == null ? targetUrl : null;
      _log?.info('AUDIO', 'Gapless pre-buffered next surah: ${nextTrack.saveKey}');
    } catch (_) {
      // Best-effort only: normal completion handler will load the next surah if preload fails.
    } finally {
      _isPreloadingNext = false;
    }
  }

  void _onPlayerIndexChanged(int? idx) {
    if (_disposed || _isLoadingSource || idx == null || idx <= _activePlayerIndex) {
      return;
    }
    final preloaded = _preloadedNextTrack;
    if (preloaded == null) return;

    final prevTrack = currentTrack;
    if (prevTrack != null) {
      unawaited(_savePosition?.call(prevTrack.saveKey, 0));
    }

    _activePlayerIndex = idx;

    final advanced = _queueSystem.advanceNext();
    if (!advanced || _queueSystem.currentTrack?.saveKey != preloaded.saveKey) {
      _resetPreloadState();
      return;
    }

    _isPlayingOffline = _preloadedNextIsOffline;
    _activeRawStreamUrl = _preloadedNextRawUrl;
    _resetPreloadState();

    _pinnedResumePosition = null;
    _position = Duration.zero;
    _duration = _player.duration ?? Duration.zero;
    _bufferedPosition = Duration.zero;
    _lastNotifiedSec = 0;
    positionListenable.value = Duration.zero;
    if (wordPositionMsListenable.hasListeners) {
      wordPositionMsListenable.value = 0;
    }
    _warmedNextRedirect = false;
    _pendingTimingTrack =
        (preloaded.timingBaseUrl.trim().isNotEmpty && _prefetchTiming != null)
            ? preloaded
            : null;

    _persistSession();
    unawaited(_recordRecent?.call(preloaded));
    _triggerDeferredTimingPrefetch();
    _warmNextTrackRedirect();
    _notify();
  }



  Future<void> playQueue(
    List<PlaybackTrack> tracks, {
    int startIndex = 0,
    bool resumeSavedPosition = false,
  }) async {
    if (tracks.isEmpty) return;
    unawaited(NotificationPermission.ensureRequestedOnce());
    final clampedIdx = startIndex.clamp(0, tracks.length - 1);
    _reconnectTimer?.cancel();
    _reconnectAttempts = 0;
    _isHandlingError = false;
    _pinnedResumePosition = null;
    _queueSystem.replaceQueue(tracks, startIndex: clampedIdx);
    _persistSession();
    _wantsToPlay = true;

    final track = currentTrack!;
    unawaited(_recordRecent?.call(track));
    Duration startPos = Duration.zero;
    if (resumeSavedPosition) {
      final savedMs = _readPosition?.call(track.saveKey) ?? 0;
      if (savedMs > 3000) {
        startPos = Duration(milliseconds: savedMs);
      }
    }
    await _loadCurrent(resumeFrom: startPos, autoPlay: true);
  }

  void playNext(PlaybackTrack track) {
    final wasEmpty = _queueSystem.isEmpty;
    _queueSystem.playNext(track);
    unawaited(_dropPreloadedNext());
    _persistSession();
    if (wasEmpty) {
      unawaited(play());
    }
  }

  void addToQueue(PlaybackTrack track) {
    final wasEmpty = _queueSystem.isEmpty;
    _queueSystem.addToQueue(track);
    if (_preloadedNextTrack != null &&
        _peekNextTrackForPreload()?.saveKey != _preloadedNextTrack?.saveKey) {
      unawaited(_dropPreloadedNext());
    }
    _persistSession();
    if (wasEmpty) {
      unawaited(play());
    }
  }

  void reorderQueue(int oldIndex, int newIndex) {
    _queueSystem.reorder(oldIndex, newIndex);
    unawaited(_dropPreloadedNext());
    _persistSession();
  }

  Future<void> removeFromQueue(int index) async {
    final removedCurrent = _queueSystem.removeAt(index);
    if (!removedCurrent) {
      unawaited(_dropPreloadedNext());
    }
    _persistSession();
    if (removedCurrent) {
      _pinnedResumePosition = null;
      if (currentTrack != null) {
        await _loadCurrent(resumeFrom: Duration.zero, autoPlay: _wantsToPlay);
      } else {
        await stop();
      }
    }
  }

  Future<void> jumpToIndex(int index) async {
    if (!_queueSystem.jumpTo(index)) return;
    _persistPosition(force: true);
    _pinnedResumePosition = null;
    _wantsToPlay = true;
    _persistSession();
    unawaited(_recordRecent?.call(currentTrack!));
    await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
  }

  /// Claims OS audio focus (Android) & activates AVAudioSession (iOS) before playback,
  /// ensuring other media apps pause cleanly and iOS background/lock-screen audio stays active.
  Future<void> _activateAudioSession() async {
    if (_isDucked && !_isMuted) {
      _isDucked = false;
      try {
        await _player.setVolume(1.0);
      } catch (_) {}
    }
    final session = _audioSession;
    if (session == null) return;
    try {
      await session.setActive(true);
    } catch (_) {}
  }

  Future<void> play() async {
    if (currentTrack == null) return;
    unawaited(NotificationPermission.ensureRequestedOnce());
    _wantsToPlay = true;
    if (_isLoadingSource) {
      _status = PlaybackStatus.loading;
      _notify();
      return;
    }
    final proc = _player.processingState;
    final needsReload = _player.audioSource == null ||
        proc == ProcessingState.idle ||
        proc == ProcessingState.completed ||
        _status == PlaybackStatus.idle ||
        _status == PlaybackStatus.completed ||
        _status == PlaybackStatus.error ||
        _status == PlaybackStatus.reconnecting;
    if (needsReload) {
      final startFrom = (proc == ProcessingState.completed &&
              _status == PlaybackStatus.completed)
          ? Duration.zero
          : (_pinnedResumePosition ?? _position);
      _reconnectTimer?.cancel();
      _reconnectAttempts = 0;
      _isHandlingError = false;
      await _loadCurrent(resumeFrom: startFrom, autoPlay: true);
    } else {
      final gen = _loadGeneration;
      await _activateAudioSession();
      if (_disposed || gen != _loadGeneration || !_wantsToPlay) return;
      _status = PlaybackStatus.playing;
      _notify();
      unawaited(
        _player.play().catchError(
          (Object e) => _handlePlaybackError(e, expectedGen: gen),
        ),
      );
    }
  }

  Future<void> pause() async {
    final wasLoadingOrReconnecting = _isLoadingSource ||
        _status == PlaybackStatus.loading ||
        _status == PlaybackStatus.buffering ||
        _status == PlaybackStatus.reconnecting;
    _wantsToPlay = false;
    _reconnectTimer?.cancel();
    _isHandlingError = false;
    if (wasLoadingOrReconnecting) {
      // Cancel in-flight load & stop ExoPlayer network fetch immediately while keeping track/position.
      _loadGeneration++;
      _isLoadingSource = false;
      _status = PlaybackStatus.paused;
      _notify();
      try {
        await _player.stop();
      } catch (_) {}
    } else {
      _status = PlaybackStatus.paused;
      _notify();
      try {
        await _player.pause();
      } catch (_) {}
    }
    _persistPosition(force: true);
  }

  Future<void> stop() async {
    _wantsToPlay = false;
    _handlingCompletion = false;
    _isLoadingSource = false;
    _isHandlingError = false;
    _pinnedResumePosition = null;
    _activeRawStreamUrl = null;
    _pendingTimingTrack = null;
    _warmedNextRedirect = false;
    _resetPreloadState();
    _loadGeneration++;
    _reconnectTimer?.cancel();
    cancelSleepTimer();
    try {
      await _player.stop();
    } catch (_) {}
    if (_audioSession != null) {
      unawaited(_audioSession!.setActive(false).catchError((_) => false));
    }
    _status = PlaybackStatus.idle;
    _notify();
  }

  Future<void> togglePlayPause() async {
    if (_status == PlaybackStatus.playing || _wantsToPlay) {
      await pause();
    } else {
      await play();
    }
  }

  Future<void> skipBy(Duration delta) async {
    if (currentTrack == null) return;
    final rawMs = _position.inMilliseconds + delta.inMilliseconds;
    final maxMs = _duration.inMilliseconds;
    final clamped = maxMs > 0 ? rawMs.clamp(0, maxMs) : (rawMs < 0 ? 0 : rawMs);
    await seek(Duration(milliseconds: clamped));
  }

  Future<void> toggleMute() async {
    _isMuted = !_isMuted;
    await _player.setVolume(_isMuted ? 0.0 : 1.0);
    _notify();
  }

  Future<void> next() async {
    if (_queueSystem.isEmpty) return;
    _persistPosition(force: true);
    if (_preloadedNextTrack != null && !_isLoadingSource) {
      _wantsToPlay = true;
      try {
        await _player.seekToNext();
        if (!_player.playing && !_disposed) {
          final gen = _loadGeneration;
          await _activateAudioSession();
          if (_disposed || gen != _loadGeneration || !_wantsToPlay) return;
          unawaited(
            _player.play().catchError(
              (Object e) => _handlePlaybackError(e, expectedGen: gen),
            ),
          );
        }
        return;
      } catch (_) {
        _resetPreloadState();
      }
    }
    if (_queueSystem.advanceNext()) {
      _pinnedResumePosition = null;
      _wantsToPlay = true;
      _persistSession();
      unawaited(_recordRecent?.call(currentTrack!));
      await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
    }
  }

  Future<void> previous() async {
    if (_queueSystem.isEmpty) return;
    if (_position.inSeconds > 3 || !_queueSystem.hasPrevious) {
      await seek(Duration.zero);
      return;
    }
    _persistPosition(force: true);
    if (_queueSystem.stepPrevious()) {
      _pinnedResumePosition = null;
      _wantsToPlay = true;
      _persistSession();
      unawaited(_recordRecent?.call(currentTrack!));
      await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
    }
  }

  void setWordTrackingActive(bool active) {
    if (active) {
      _wordTrackingRefCount++;
      wordPositionMsListenable.value = _position.inMilliseconds;
      _highFreqPosSub ??= _player
          .createPositionStream(
            minPeriod: const Duration(milliseconds: 30),
            maxPeriod: const Duration(milliseconds: 50),
          )
          .listen((pos) {
            if (_disposed ||
                _isLoadingSource ||
                _status != PlaybackStatus.playing ||
                _duration <= Duration.zero ||
                _player.processingState != ProcessingState.ready ||
                !_player.playing) {
              return;
            }
            if (wordPositionMsListenable.hasListeners) {
              wordPositionMsListenable.value = pos.inMilliseconds;
            }
          });
    } else {
      _wordTrackingRefCount = (_wordTrackingRefCount - 1).clamp(0, 999);
      if (_wordTrackingRefCount == 0) {
        _highFreqPosSub?.cancel();
        _highFreqPosSub = null;
      }
    }
  }

  Future<void> seek(Duration target) async {
    _pinnedResumePosition = target > Duration.zero ? target : null;
    _position = target;
    _lastNotifiedSec = target.inSeconds;
    positionListenable.value = target;
    if (wordPositionMsListenable.hasListeners) {
      wordPositionMsListenable.value = target.inMilliseconds;
    }
    if (!_isLoadingSource &&
        _player.audioSource != null &&
        _player.processingState != ProcessingState.idle) {
      try {
        await _player.seek(target);
      } catch (_) {}
    }
    _persistPosition(force: true);
    _notify();
  }

  void cycleRepeatMode() {
    _queueSystem.cycleRepeatMode();
    if (repeatMode == PlaybackRepeatMode.one) {
      unawaited(_dropPreloadedNext());
    }
    _persistSession();
  }

  void setSleepTimer(Duration duration) {
    cancelSleepTimer();
    _stopAfterCurrentSurah = false;
    _sleepTarget = DateTime.now().add(duration);
    sleepRemainingListenable.value = duration;
    _sleepTicker = Timer.periodic(const Duration(seconds: 1), (_) {
      final rem = sleepRemaining;
      if (rem == null || rem <= Duration.zero) {
        sleepRemainingListenable.value = null;
        unawaited(_triggerSleepFadeAndPause());
      } else {
        sleepRemainingListenable.value = rem;
      }
    });
    _log?.info('SLEEP', 'Sleep timer set for ${duration.inMinutes}m');
    _notify();
  }

  void setSleepAfterCurrentSurah() {
    cancelSleepTimer();
    _stopAfterCurrentSurah = true;
    unawaited(_dropPreloadedNext());
    sleepRemainingListenable.value = null;
    _log?.info('SLEEP', 'Sleep timer set to end of current surah');
    _notify();
  }

  void cancelSleepTimer() {
    _sleepTicker?.cancel();
    _sleepTicker = null;
    _sleepTarget = null;
    _stopAfterCurrentSurah = false;
    sleepRemainingListenable.value = null;
    _notify();
  }

  Future<void> _triggerSleepFadeAndPause() async {
    _sleepTicker?.cancel();
    _sleepTicker = null;
    _sleepTarget = null;
    sleepRemainingListenable.value = null;
    if (isPlaying) {
      if (!_isMuted) {
        for (final vol in const [0.7, 0.4, 0.15]) {
          if (_disposed || !isPlaying) break;
          try {
            await _player.setVolume(vol);
          } catch (_) {}
          await Future<void>.delayed(const Duration(milliseconds: 900));
        }
      }
      if (_disposed) return;
      await pause();
      if (!_isMuted && !_disposed) {
        try {
          await _player.setVolume(1.0);
        } catch (_) {}
      }
    }
    _notify();
  }

  Future<void> _loadCurrent({
    required Duration resumeFrom,
    required bool autoPlay,
    bool bypassLocalFile = false,
    bool forceFallback = false,
  }) async {
    final track = currentTrack;
    if (track == null) return;

    final gen = ++_loadGeneration;
    _handlingCompletion = false;
    _isHandlingError = false;
    _isLoadingSource = true;
    _reconnectTimer?.cancel();
    _activeRawStreamUrl = null;
    _pendingTimingTrack =
        (track.timingBaseUrl.trim().isNotEmpty && _prefetchTiming != null)
            ? track
            : null;
    _warmedNextRedirect = false;
    _resetPreloadState();
    _activePlayerIndex = 0;
    if (resumeFrom > Duration.zero) {
      _pinnedResumePosition = resumeFrom;
    }

    _position = resumeFrom;
    _duration = Duration.zero;
    _bufferedPosition = Duration.zero;
    _lastNotifiedSec = resumeFrom.inSeconds;
    positionListenable.value = resumeFrom;
    if (wordPositionMsListenable.hasListeners) {
      wordPositionMsListenable.value = resumeFrom.inMilliseconds;
    }
    _status = PlaybackStatus.loading;
    _notify();

    try {
      final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
      final targetStreamUrl = track.resolveAudioUrl(
        useFallback: forceFallback,
        iosNativeOnly: isIos,
      );
      final offlinePath = bypassLocalFile
          ? null
          : await (_resolveCompletedPath?.call(track.saveKey) ?? Future<String?>.value(null));
      if (gen != _loadGeneration || _disposed) return;

      String effectiveStreamUrl = targetStreamUrl;
      if (offlinePath == null) {
        _activeRawStreamUrl = targetStreamUrl;
      }
      // Use already-warmed direct CDN URL synchronously (0ms) without blocking cold taps on extra HEAD hops.
      // Skip extensionless CDN URLs on iOS so AVPlayer always sees `.flac`/`.m4a` in the URL path.
      if (offlinePath == null && !isIos && _peekStreamUrl != null) {
        final cachedDirect = _peekStreamUrl(targetStreamUrl);
        if (cachedDirect != null && cachedDirect.isNotEmpty) {
          effectiveStreamUrl = cachedDirect;
        }
      }

      // Pure 1x native direct streaming (ExoPlayer / AVPlayer / libmpv) — instant HTTP 206 seeking.
      final resolved = buildPlatformAudioSource(
        streamUrl: effectiveStreamUrl,
        completedLocalPath: offlinePath,
      );

      _isPlayingOffline = resolved.isOfflineFile;
      if (_isPlayingOffline) {
        _triggerDeferredTimingPrefetch();
      }

      final loadedDur = await _player
          .setAudioSources(
            [resolved.source],
            initialIndex: 0,
            initialPosition: resumeFrom > Duration.zero ? resumeFrom : null,
            preload: true,
          )
          .timeout(const Duration(seconds: 25));
      if (gen != _loadGeneration || _disposed) return;
      _isLoadingSource = false;

      final dur = loadedDur ?? _player.duration;
      if (dur != null && dur > Duration.zero) {
        _duration = dur;
      }

      _reconnectAttempts = 0;
      if (autoPlay && _wantsToPlay) {
        await _activateAudioSession();
        if (gen != _loadGeneration || _disposed || !_wantsToPlay) return;
        _status = _player.processingState == ProcessingState.ready
            ? PlaybackStatus.playing
            : PlaybackStatus.buffering;
        _notify();
        unawaited(
          _player.play().catchError(
            (Object e) => _handlePlaybackError(e, expectedGen: gen),
          ),
        );
        if (_status == PlaybackStatus.playing) {
          _triggerDeferredTimingPrefetch();
          _warmNextTrackRedirect();
        }

      } else {
        _status = PlaybackStatus.paused;
        _notify();
      }
      if (_isMuted) {
        unawaited(_player.setVolume(0.0));
      }
    } on PlayerInterruptedException {
      return;
    } catch (e) {
      if (gen != _loadGeneration || _disposed) return;
      if (!bypassLocalFile && _isPlayingOffline) {
        _log?.warn('AUDIO', 'Corrupt local file for ${track.saveKey}; falling back to stream');
        await _evictCorruptLocal?.call(track.saveKey);
        if (gen != _loadGeneration || _disposed) return;
        await _loadCurrent(
          resumeFrom: resumeFrom,
          autoPlay: autoPlay,
          bypassLocalFile: true,
        );
        return;
      }
      final isIos = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
      final fallbackMasterUrl = track
          .resolveAudioUrl(useFallback: true, iosNativeOnly: isIos)
          .trim();
      final triedDifferentStream =
          !forceFallback &&
          !_isPlayingOffline &&
          fallbackMasterUrl.isNotEmpty &&
          _activeRawStreamUrl != null &&
          _activeRawStreamUrl != fallbackMasterUrl;
      if (triedDifferentStream) {
        _log?.warn('AUDIO', 'Stream failed for ${track.saveKey} ($_activeRawStreamUrl); falling back to $fallbackMasterUrl');
        _invalidateStreamUrl?.call(_activeRawStreamUrl!);
        await _loadCurrent(
          resumeFrom: resumeFrom,
          autoPlay: autoPlay,
          bypassLocalFile: bypassLocalFile,
          forceFallback: true,
        );
        return;
      }
      _isLoadingSource = false;
      _handlePlaybackError(e, expectedGen: gen);
    }
  }

  void _handlePlaybackError(Object error, {required int expectedGen}) {
    if (_disposed ||
        currentTrack == null ||
        expectedGen != _loadGeneration ||
        error is PlayerInterruptedException ||
        _isHandlingError) {
      return;
    }
    _isHandlingError = true;
    final rawUrl = _activeRawStreamUrl;
    if (rawUrl != null) {
      _invalidateStreamUrl?.call(rawUrl);
    }
    if (_position > Duration.zero) {
      _pinnedResumePosition = _position;
    }
    _log?.warn(
      'AUDIO',
      'Playback error at ${(_pinnedResumePosition ?? _position).inSeconds}s: $error',
    );
    unawaited(_handlePlaybackErrorAsync(expectedGen));
  }

  Future<void> _handlePlaybackErrorAsync(int expectedGen) async {
    try {
      bool offline = false;
      try {
        final results = await Connectivity().checkConnectivity();
        offline = results.isEmpty || results.every((r) => r == ConnectivityResult.none);
      } catch (_) {}

      if (_disposed || currentTrack == null || expectedGen != _loadGeneration) return;

      if (offline) {
        _reconnectTimer?.cancel();
        _reconnectAttempts = 0;
        final wasError = _status == PlaybackStatus.error;
        _status = _wantsToPlay ? PlaybackStatus.reconnecting : PlaybackStatus.error;
        if (!wasError) {
          playbackErrorListenable.value = playbackErrorListenable.value + 1;
        }
        _notify();
        return;
      }

      if (_wantsToPlay && _reconnectAttempts < 5) {
        _reconnectAttempts++;
        _status = PlaybackStatus.reconnecting;
        _notify();

        _reconnectTimer?.cancel();
        final backoffSecs = const [1, 2, 4, 8, 15][_reconnectAttempts - 1];
        _reconnectTimer = Timer(Duration(seconds: backoffSecs), () {
          if (!_disposed &&
              _wantsToPlay &&
              currentTrack != null &&
              expectedGen == _loadGeneration) {
            final resumeAt = _pinnedResumePosition ?? _position;
            unawaited(_loadCurrent(resumeFrom: resumeAt, autoPlay: true));
          }
        });
      } else {
        _status = PlaybackStatus.error;
        playbackErrorListenable.value = playbackErrorListenable.value + 1;
        _notify();
      }
    } finally {
      if (expectedGen == _loadGeneration) {
        _isHandlingError = false;
      }
    }
  }

  void _onPlayerState(PlayerState state) {
    if (_disposed || _isLoadingSource) return;
    switch (state.processingState) {
      case ProcessingState.idle:
        if (_status != PlaybackStatus.reconnecting &&
            _status != PlaybackStatus.error &&
            _status != PlaybackStatus.paused &&
            _status != PlaybackStatus.loading) {
          _status = PlaybackStatus.idle;
        }
      case ProcessingState.loading:
        if (!_wantsToPlay) {
          _status = PlaybackStatus.paused;
          break;
        }
        _status = PlaybackStatus.loading;
      case ProcessingState.buffering:
            if (!_wantsToPlay) {
          _status = PlaybackStatus.paused;
          break;
        }
        _status = PlaybackStatus.buffering;
      case ProcessingState.ready:
        _reconnectAttempts = 0;
        _status = state.playing ? PlaybackStatus.playing : PlaybackStatus.paused;
        if (state.playing) {
          final pos = _player.position;
          if (_pinnedResumePosition != null &&
              pos >= _pinnedResumePosition! - const Duration(seconds: 3)) {
            _pinnedResumePosition = null;
          }
          if (wordPositionMsListenable.hasListeners && _duration > Duration.zero) {
            wordPositionMsListenable.value = pos.inMilliseconds;
          }
          _triggerDeferredTimingPrefetch();
          _warmNextTrackRedirect();
        }
      case ProcessingState.completed:
        if (_handlingCompletion ||
            _status == PlaybackStatus.loading ||
            _status == PlaybackStatus.reconnecting) {
          return;
        }
        final isPrematureDrop = !_isPlayingOffline &&
            _wantsToPlay &&
            (_duration <= Duration.zero ||
                (_duration > const Duration(seconds: 10) &&
                    (_duration - _position) > const Duration(seconds: 3)));
        if (isPrematureDrop) {
          _log?.warn(
            'AUDIO',
            'Remote stream interrupted at ${_position.inSeconds}s/${_duration.inSeconds}s; recovering',
          );
          _handlePlaybackError('Stream interrupted early', expectedGen: _loadGeneration);
          return;
        }
        _pinnedResumePosition = null;
        _status = PlaybackStatus.completed;
        unawaited(_handleTrackCompleted(_loadGeneration));
    }
    _notify();
  }

  void _onPosition(Duration pos) {
    if (_disposed || _isLoadingSource) return;
    if (_pinnedResumePosition != null &&
        _pinnedResumePosition! > const Duration(seconds: 2) &&
        pos < const Duration(seconds: 2) &&
        _player.processingState != ProcessingState.ready) {
      return;
    }
    _position = pos;
    if (_highFreqPosSub == null &&
        wordPositionMsListenable.hasListeners &&
        _status == PlaybackStatus.playing &&
        _duration > Duration.zero &&
        _player.processingState == ProcessingState.ready &&
        _player.playing) {
      wordPositionMsListenable.value = pos.inMilliseconds;
    }
    final sec = pos.inSeconds;
    if (sec != _lastNotifiedSec) {
      _lastNotifiedSec = sec;
      positionListenable.value = pos;
      _maybePreloadNextTrack(pos);
    }
    _persistPosition(force: false);
  }

  void _persistPosition({required bool force}) {
    if (_isLoadingSource) return;
    final track = currentTrack;
    if (track == null || _savePosition == null) return;
    final now = DateTime.now();
    if (force || now.difference(_lastSavedAt).inSeconds >= 30) {
      _lastSavedAt = now;
      unawaited(_savePosition.call(track.saveKey, _position.inMilliseconds));
    }
  }

  void persistNow() {
    _persistPosition(force: true);
    _persistSession(immediate: true);
  }

  void _persistSession({bool immediate = false}) {
    if (_saveSession == null || _queueSystem.isEmpty) return;
    if (immediate) {
      _sessionSaveTimer?.cancel();
      _sessionSaveTimer = null;
      _writeSessionNow();
      return;
    }
    _sessionSaveTimer?.cancel();
    _sessionSaveTimer = Timer(const Duration(seconds: 1), _writeSessionNow);
  }

  void _writeSessionNow() {
    if (_disposed || _saveSession == null || _queueSystem.isEmpty) return;
    final all = _queueSystem.tracks;
    final idx = _queueSystem.currentIndex.clamp(0, all.length - 1);
    const maxSaved = 30;
    final List<PlaybackTrack> savedQueue;
    final int savedIdx;
    if (all.length <= maxSaved) {
      savedQueue = all;
      savedIdx = idx;
    } else {
      final start = (idx - 10).clamp(0, all.length - maxSaved);
      savedQueue = all.sublist(start, start + maxSaved);
      savedIdx = idx - start;
    }
    unawaited(
      _saveSession.call(
        PlaybackSessionSnapshot(
          queue: savedQueue,
          currentIndex: savedIdx,
          repeatMode: _queueSystem.repeatMode,
          durationMs: _duration.inMilliseconds,
        ),
      ),
    );
  }

  Future<void> _handleTrackCompleted(int gen) async {
    if (_handlingCompletion || gen != _loadGeneration || _disposed) return;
    _handlingCompletion = true;
    try {
      final track = currentTrack;
      if (track != null) {
        unawaited(_savePosition?.call(track.saveKey, 0));
      }
        if (_stopAfterCurrentSurah) {
        _stopAfterCurrentSurah = false;
        await pause();
        await seek(Duration.zero);
        return;
      }
      if (repeatMode == PlaybackRepeatMode.one) {
        _wantsToPlay = true;
        if (_player.audioSource != null) {
          try {
            _position = Duration.zero;
            _lastNotifiedSec = 0;
            positionListenable.value = Duration.zero;
            if (wordPositionMsListenable.hasListeners) {
              wordPositionMsListenable.value = 0;
            }
            await _player.seek(Duration.zero);
            _status = PlaybackStatus.playing;
            _notify();
            unawaited(
              _player.play().catchError(
                (Object e) => _handlePlaybackError(e, expectedGen: gen),
              ),
            );
            return;
          } catch (_) {}
        }
        await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
      } else if (hasNext) {
        await next();
      } else {
        _wantsToPlay = false;
        _position = Duration.zero;
        _lastNotifiedSec = 0;
        positionListenable.value = Duration.zero;
        if (wordPositionMsListenable.hasListeners) {
          wordPositionMsListenable.value = 0;
        }
        _status = PlaybackStatus.completed;
        _notify();
        try {
          await _player.pause();
          await _player.seek(Duration.zero);
        } catch (_) {}
      }
    } finally {
      if (gen == _loadGeneration) {
        _handlingCompletion = false;
      }
    }
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _queueSystem.removeListener(_notify);
    _reconnectTimer?.cancel();
    _sessionSaveTimer?.cancel();
    _sleepTicker?.cancel();
    _stateSub.cancel();
    _highFreqPosSub?.cancel();
    _posSub.cancel();
    _durSub.cancel();
    _bufSub.cancel();
    _errSub.cancel();
    _idxSub.cancel();
    _connSub?.cancel();
    _interruptSub?.cancel();
    _noisySub?.cancel();
    positionListenable.dispose();
    wordPositionMsListenable.dispose();
    sleepRemainingListenable.dispose();
    playbackErrorListenable.dispose();
    _player.dispose();
    super.dispose();
  }
}
