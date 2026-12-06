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
typedef StreamProxyWrapper = String Function(String saveKey, String upstreamUrl);
typedef DirectUrlResolver = Future<String> Function(String streamUrl);
typedef DirectUrlInvalidator = void Function(String streamUrl);
typedef CorruptFileEvictor = Future<void> Function(String saveKey);
typedef PositionSaver = Future<void> Function(String saveKey, int positionMs);
typedef PositionReader = int Function(String saveKey);
typedef SessionSaver = Future<void> Function(PlaybackSessionSnapshot snapshot);
typedef SessionReader = PlaybackSessionSnapshot? Function();
typedef RecentTrackRecorder = Future<void> Function(PlaybackTrack track);
typedef AudioTimingPrefetcher = Future<void> Function(PlaybackTrack track);
typedef AudioLosslessReader = bool Function();

/// Isolated Zero-DSP Audio Engine.
/// Delegates queue state to QueueSystem; owns raw playback, AudioSession,
/// offline/stream-cache resolution, network recovery, and sleep timer.
class AudioSystem extends ChangeNotifier {
  final AudioPlayer _player;
  final QueueSystem _queueSystem;
  final PathResolver? _resolveCompletedPath;
  final PathResolver? _resolveCachedStreamPath;
  final StreamProxyWrapper? _wrapStreamProxy;
  final DirectUrlResolver? _resolveDirectUrl;
  final DirectUrlInvalidator? _invalidateDirectUrl;
  final CorruptFileEvictor? _evictCorruptLocal;
  final PositionSaver? _savePosition;
  final PositionReader? _readPosition;
  final SessionSaver? _saveSession;
  final SessionReader? _readSession;
  final RecentTrackRecorder? _recordRecent;
  final AudioTimingPrefetcher? _prefetchTiming;
  final AudioLosslessReader? _readLosslessAudio;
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

  DateTime? _sleepTarget;
  bool _stopAfterCurrentSurah = false;
  Timer? _sleepTicker;

  bool _wantsToPlay = false;
  bool _handlingCompletion = false;
  bool _isLoadingSource = false;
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
  late final StreamSubscription<PlaybackEvent> _eventSub;
  late final StreamSubscription<PlayerException> _errSub;
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  bool _wasPlayingBeforeInterruption = false;
  StreamSubscription<AudioInterruptionEvent>? _interruptSub;
  StreamSubscription<void>? _noisySub;

  factory AudioSystem({
    AudioPlayer? player,
    QueueSystem? queueSystem,
    PathResolver? resolveCompletedPath,
    PathResolver? resolveCachedStreamPath,
    StreamProxyWrapper? wrapStreamProxy,
    DirectUrlResolver? resolveDirectUrl,
    DirectUrlInvalidator? invalidateDirectUrl,
    CorruptFileEvictor? evictCorruptLocal,
    PositionSaver? savePosition,
    PositionReader? readPosition,
    SessionSaver? saveSession,
    SessionReader? readSession,
    RecentTrackRecorder? recordRecent,
    AudioTimingPrefetcher? prefetchTiming,
    AudioLosslessReader? readLosslessAudio,
    LogSystem? log,
  }) {
    final isAndroid = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    final isApple = !kIsWeb &&
        (defaultTargetPlatform == TargetPlatform.iOS ||
            defaultTargetPlatform == TargetPlatform.macOS);
    final effectivePlayer = player ??
        AudioPlayer(
          handleInterruptions: false,
          useProxyForRequestHeaders: false,
          maxSkipsOnError: 0,
          audioLoadConfiguration: (isAndroid || isApple)
              ? const AudioLoadConfiguration(
                  androidLoadControl: AndroidLoadControl(
                    minBufferDuration: Duration(seconds: 15),
                    maxBufferDuration: Duration(seconds: 45),
                    bufferForPlaybackDuration: Duration(milliseconds: 500),
                    bufferForPlaybackAfterRebufferDuration: Duration(milliseconds: 1000),
                  ),
                  darwinLoadControl: DarwinLoadControl(
                    automaticallyWaitsToMinimizeStalling: false,
                    preferredForwardBufferDuration: Duration(seconds: 10),
                  ),
                )
              : null,
        );
    return AudioSystem._(
      player: effectivePlayer,
      queueSystem: queueSystem,
      resolveCompletedPath: resolveCompletedPath,
      resolveCachedStreamPath: resolveCachedStreamPath,
      wrapStreamProxy: wrapStreamProxy,
      resolveDirectUrl: resolveDirectUrl,
      invalidateDirectUrl: invalidateDirectUrl,
      evictCorruptLocal: evictCorruptLocal,
      savePosition: savePosition,
      readPosition: readPosition,
      saveSession: saveSession,
      readSession: readSession,
      recordRecent: recordRecent,
      prefetchTiming: prefetchTiming,
      readLosslessAudio: readLosslessAudio,
      log: log,
    );
  }

  AudioSystem._({
    required AudioPlayer player,
    QueueSystem? queueSystem,
    PathResolver? resolveCompletedPath,
    PathResolver? resolveCachedStreamPath,
    StreamProxyWrapper? wrapStreamProxy,
    DirectUrlResolver? resolveDirectUrl,
    DirectUrlInvalidator? invalidateDirectUrl,
    CorruptFileEvictor? evictCorruptLocal,
    PositionSaver? savePosition,
    PositionReader? readPosition,
    SessionSaver? saveSession,
    SessionReader? readSession,
    RecentTrackRecorder? recordRecent,
    AudioTimingPrefetcher? prefetchTiming,
    AudioLosslessReader? readLosslessAudio,
    LogSystem? log,
  })  : _player = player,
        _queueSystem = queueSystem ?? QueueSystem(),
        _resolveCompletedPath = resolveCompletedPath,
        _resolveCachedStreamPath = resolveCachedStreamPath,
        _wrapStreamProxy = wrapStreamProxy,
        _resolveDirectUrl = resolveDirectUrl,
        _invalidateDirectUrl = invalidateDirectUrl,
        _evictCorruptLocal = evictCorruptLocal,
        _savePosition = savePosition,
        _readPosition = readPosition,
        _saveSession = saveSession,
        _readSession = readSession,
        _recordRecent = recordRecent,
        _prefetchTiming = prefetchTiming,
        _readLosslessAudio = readLosslessAudio,
        _log = log {
    _queueSystem.addListener(_notify);
    _stateSub = _player.playerStateStream.listen(_onPlayerState);
    _posSub = _player.positionStream.listen(_onPosition);
    _durSub = _player.durationStream.listen((dur) {
      if (_isLoadingSource) return;
      if (dur != null && dur > Duration.zero && dur != _duration) {
        _duration = dur;
        _persistSession();
        _notify();
      }
    });
    _bufSub = _player.bufferedPositionStream.listen((buf) {
      if (_isLoadingSource) return;
      _bufferedPosition = buf;
    });
    _eventSub = _player.playbackEventStream.listen(
      (_) {},
      onError: (Object err, StackTrace _) => _handlePlaybackError(err),
    );
    _errSub = _player.errorStream.listen(_handlePlaybackError);
  }

  void restoreLastSessionSync() {
    _restoreLastSession();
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
      await session.configure(const AudioSessionConfiguration.music());
      _noisySub = session.becomingNoisyEventStream.listen((_) {
        if (isPlaying) unawaited(pause());
      });
      _interruptSub = session.interruptionEventStream.listen((event) {
        if (event.begin) {
          switch (event.type) {
            case AudioInterruptionType.duck:
              if (!_isMuted) unawaited(_player.setVolume(0.30));
            case AudioInterruptionType.pause:
              _wasPlayingBeforeInterruption = isPlaying;
              if (_wasPlayingBeforeInterruption) unawaited(pause());
            case AudioInterruptionType.unknown:
              // Another media app took audio focus — pause cleanly and do not auto-resume.
              _wasPlayingBeforeInterruption = false;
              if (isPlaying) unawaited(pause());
          }
        } else {
          switch (event.type) {
            case AudioInterruptionType.duck:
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
        final hasNet = results.any((r) => r != ConnectivityResult.none);
        if (hasNet &&
            (_status == PlaybackStatus.reconnecting ||
                _status == PlaybackStatus.error) &&
            currentTrack != null &&
            _wantsToPlay) {
          _log?.info('AUDIO', 'Connectivity restored — resuming playback');
          _reconnectTimer?.cancel();
          unawaited(_loadCurrent(resumeFrom: _position, autoPlay: true, forceFreshUrl: true));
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
  bool get isPlaying => _player.playing || _status == PlaybackStatus.playing;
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

  Future<void> playQueue(List<PlaybackTrack> tracks, {int startIndex = 0}) async {
    if (tracks.isEmpty) return;
    unawaited(NotificationPermission.ensureRequestedOnce());
    final clampedIdx = startIndex.clamp(0, tracks.length - 1);
    _reconnectTimer?.cancel();
    _reconnectAttempts = 0;
    _queueSystem.replaceQueue(tracks, startIndex: clampedIdx);
    _persistSession();
    _wantsToPlay = true;

    final track = currentTrack!;
    unawaited(_recordRecent?.call(track));
    await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
  }

  void playNext(PlaybackTrack track) {
    final wasEmpty = _queueSystem.isEmpty;
    _queueSystem.playNext(track);
    _persistSession();
    if (wasEmpty) {
      unawaited(play());
    }
  }

  void addToQueue(PlaybackTrack track) {
    final wasEmpty = _queueSystem.isEmpty;
    _queueSystem.addToQueue(track);
    _persistSession();
    if (wasEmpty) {
      unawaited(play());
    }
  }

  void reorderQueue(int oldIndex, int newIndex) {
    _queueSystem.reorder(oldIndex, newIndex);
    _persistSession();
  }

  Future<void> removeFromQueue(int index) async {
    final removedCurrent = _queueSystem.removeAt(index);
    _persistSession();
    if (removedCurrent) {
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
    _wantsToPlay = true;
    _persistSession();
    unawaited(_recordRecent?.call(currentTrack!));
    await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
  }

  Future<void> play() async {
    if (currentTrack == null) return;
    unawaited(NotificationPermission.ensureRequestedOnce());
    _wantsToPlay = true;
    final proc = _player.processingState;
    final needsReload = _player.audioSource == null ||
        proc == ProcessingState.idle ||
        proc == ProcessingState.completed ||
        _status == PlaybackStatus.idle ||
        _status == PlaybackStatus.completed ||
        _status == PlaybackStatus.error ||
        _status == PlaybackStatus.reconnecting;
    if (needsReload) {
      final startFrom = (proc == ProcessingState.completed ||
              _status == PlaybackStatus.completed)
          ? Duration.zero
          : _position;
      await _loadCurrent(resumeFrom: startFrom, autoPlay: true);
    } else {
      _status = PlaybackStatus.playing;
      _notify();
      unawaited(_player.play().catchError(_handlePlaybackError));
    }
  }

  Future<void> pause() async {
    _wantsToPlay = false;
    _reconnectTimer?.cancel();
    _status = PlaybackStatus.paused;
    _notify();
    await _player.pause();
    _persistPosition(force: true);
  }

  Future<void> stop() async {
    _wantsToPlay = false;
    _handlingCompletion = false;
    _loadGeneration++;
    _reconnectTimer?.cancel();
    cancelSleepTimer();
    await _player.stop();
    _status = PlaybackStatus.idle;
    _notify();
  }

  Future<void> togglePlayPause() async {
    if (_player.playing || _status == PlaybackStatus.playing || _wantsToPlay) {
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
    if (_queueSystem.advanceNext()) {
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
      _wantsToPlay = true;
      _persistSession();
      unawaited(_recordRecent?.call(currentTrack!));
      await _loadCurrent(resumeFrom: Duration.zero, autoPlay: true);
    }
  }

  /// Enables 60-120ms position polling strictly while the live word-highlight panel is open
  /// (modeled after Tibyan's createPositionStream), with zero idle cost when closed.
  void setWordTrackingActive(bool active) {
    if (active) {
      _wordTrackingRefCount++;
      wordPositionMsListenable.value = _position.inMilliseconds;
      _highFreqPosSub ??= _player
          .createPositionStream(
            minPeriod: const Duration(milliseconds: 60),
            maxPeriod: const Duration(milliseconds: 100),
          )
          .listen((pos) {
            // Freeze timeline while loading/buffering/paused so words NEVER run ahead
            // of audio during reciter switches, mid-surah seeks, or slow network stalls.
            if (_isLoadingSource ||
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
    _position = target;
    _lastNotifiedSec = target.inSeconds;
    positionListenable.value = target;
    if (wordPositionMsListenable.hasListeners) {
      wordPositionMsListenable.value = target.inMilliseconds;
    }
    if (_player.audioSource != null) {
      await _player.seek(target);
    }
    _persistPosition(force: true);
    _notify();
  }

  void cycleRepeatMode() {
    _queueSystem.cycleRepeatMode();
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
          await _player.setVolume(vol);
          await Future<void>.delayed(const Duration(milliseconds: 900));
        }
      }
      await pause();
      if (!_isMuted) await _player.setVolume(1.0);
    }
    _notify();
  }

  Future<void> _loadCurrent({
    required Duration resumeFrom,
    required bool autoPlay,
    bool bypassLocalFile = false,
    bool forceFreshUrl = false,
  }) async {
    final track = currentTrack;
    if (track == null) return;

    // Cache MP3Quran text + timings alongside the streamed audio so cached playback works 100% offline.
    if (track.timingBaseUrl.trim().isNotEmpty && _prefetchTiming != null) {
      unawaited(_prefetchTiming(track).catchError((_) {}));
    }

    final gen = ++_loadGeneration;
    _handlingCompletion = false;
    _isLoadingSource = true;
    if (_player.playing) {
      unawaited(_player.pause().catchError((_) {}));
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
      final wantsLossless = _readLosslessAudio?.call() == true;
      final targetStreamUrl = track.resolveAudioUrl(
        lossless: wantsLossless,
        iosNativeOnly: isIos,
      );
      final effectiveLossless =
          wantsLossless || (targetStreamUrl == track.downloadUrl && targetStreamUrl != track.streamUrl);
      final streamCacheKey = track.streamCacheKey(lossless: effectiveLossless);

      final offlinePath = bypassLocalFile
          ? null
          : (await _resolveCompletedPath?.call(track.saveKey) ??
              await _resolveCachedStreamPath?.call(streamCacheKey));
      if (gen != _loadGeneration || _disposed) return;

      if (forceFreshUrl && offlinePath == null) {
        _invalidateDirectUrl?.call(targetStreamUrl);
      }

      final directUrl = offlinePath != null
          ? targetStreamUrl
          : await (_resolveDirectUrl?.call(targetStreamUrl) ??
              Future<String>.value(targetStreamUrl));
      if (gen != _loadGeneration || _disposed) return;

      final effectiveUrl = offlinePath != null
          ? directUrl
          : (_wrapStreamProxy?.call(streamCacheKey, directUrl) ?? directUrl);

      final resolved = buildPlatformAudioSource(
        streamUrl: effectiveUrl,
        completedLocalPath: offlinePath,
      );

      _isPlayingOffline = resolved.isOfflineFile;

      await _player.setAudioSource(
        resolved.source,
        initialPosition: resumeFrom > Duration.zero ? resumeFrom : null,
        preload: resolved.isOfflineFile,
      );
      if (gen != _loadGeneration || _disposed) return;
      _isLoadingSource = false;
      final loadedDur = _player.duration;
      if (loadedDur != null && loadedDur > Duration.zero) {
        _duration = loadedDur;
      }

      _reconnectAttempts = 0;
      if (autoPlay && _wantsToPlay) {
        _status = PlaybackStatus.playing;
        _notify();
        unawaited(_player.play().catchError(_handlePlaybackError));
      }
      if (_isMuted) {
        unawaited(_player.setVolume(0.0));
      }
      // Pre-warm the next track's HTTP 302 CDN redirect only when streaming online.
      if (!_isPlayingOffline && _resolveDirectUrl != null) {
        final nextIdx = _queueSystem.currentIndex + 1;
        if (nextIdx >= 0 && nextIdx < _queueSystem.tracks.length) {
          final nextTrack = _queueSystem.tracks[nextIdx];
          unawaited(
            _resolveDirectUrl.call(
              nextTrack.resolveAudioUrl(
                lossless: _readLosslessAudio?.call() == true,
                iosNativeOnly: isIos,
              ),
            ),
          );
        }
      }
    } on PlayerInterruptedException {
      // Expected when user switches surahs rapidly while previous load is in flight.
      return;
    } catch (e) {
      if (gen != _loadGeneration || _disposed) return;
      if (!bypassLocalFile && _isPlayingOffline) {
        _log?.warn('AUDIO', 'Corrupt local file for ${track.saveKey}; falling back to stream');
        await _evictCorruptLocal?.call(track.saveKey);
        await _loadCurrent(
          resumeFrom: resumeFrom,
          autoPlay: autoPlay,
          bypassLocalFile: true,
        );
        return;
      }
      _isLoadingSource = false;
      _handlePlaybackError(e);
    }
  }

  void _handlePlaybackError(Object error) {
    if (_disposed || currentTrack == null) return;
    _log?.warn('AUDIO', 'Playback error: $error');
    unawaited(_handlePlaybackErrorAsync());
  }

  Future<void> _handlePlaybackErrorAsync() async {
    if (_disposed || currentTrack == null) return;

    // Fast-fail if device is completely offline so the user gets immediate feedback
    // instead of waiting 15s through exponential backoff retries.
    bool offline = false;
    try {
      final results = await Connectivity().checkConnectivity();
      offline = results.isEmpty || results.every((r) => r == ConnectivityResult.none);
    } catch (_) {}

    if (_disposed || currentTrack == null) return;

    if (!offline && _wantsToPlay && _reconnectAttempts < 4) {
      _reconnectAttempts++;
      _status = PlaybackStatus.reconnecting;
      _notify();

      _reconnectTimer?.cancel();
      final delay = Duration(seconds: 1 << (_reconnectAttempts - 1));
      _reconnectTimer = Timer(delay, () {
        if (!_disposed && _wantsToPlay && currentTrack != null) {
          unawaited(_loadCurrent(resumeFrom: _position, autoPlay: true, forceFreshUrl: true));
        }
      });
    } else {
      _status = PlaybackStatus.error;
      playbackErrorListenable.value = playbackErrorListenable.value + 1;
      _notify();
    }
  }

  void _onPlayerState(PlayerState state) {
    switch (state.processingState) {
      case ProcessingState.idle:
        if (_status != PlaybackStatus.reconnecting &&
            _status != PlaybackStatus.error &&
            _status != PlaybackStatus.paused &&
            _status != PlaybackStatus.loading) {
          _status = PlaybackStatus.idle;
        }
      case ProcessingState.loading:
        _status = state.playing ? PlaybackStatus.playing : PlaybackStatus.loading;
      case ProcessingState.buffering:
        _status = state.playing ? PlaybackStatus.playing : PlaybackStatus.buffering;
      case ProcessingState.ready:
        _reconnectAttempts = 0;
        _status = state.playing ? PlaybackStatus.playing : PlaybackStatus.paused;
        if (!_isLoadingSource && wordPositionMsListenable.hasListeners) {
          wordPositionMsListenable.value = _player.position.inMilliseconds;
        }
      case ProcessingState.completed:
        if (_handlingCompletion || _status == PlaybackStatus.loading) {
          return;
        }
        // Detect premature remote stream drop (e.g. TCP reset at 1-2 min before track end)
        // and auto-recover with a fresh signed CDN URL from the current position.
        final droppedEarly = !_isPlayingOffline &&
            _wantsToPlay &&
            _duration > const Duration(seconds: 15) &&
            _position > Duration.zero &&
            (_duration - _position) > const Duration(seconds: 4);
        if (droppedEarly && _reconnectAttempts < 4) {
          _log?.warn(
            'AUDIO',
            'Remote stream dropped early at ${_position.inSeconds}s/${_duration.inSeconds}s; recovering',
          );
          _handlePlaybackError('Stream closed early');
          return;
        }
        _status = PlaybackStatus.completed;
        unawaited(_handleTrackCompleted(_loadGeneration));
    }
    _notify();
  }

  void _onPosition(Duration pos) {
    if (_isLoadingSource) {
      return;
    }
    _position = pos;
    // Never fight _highFreqPosSub and never advance words while buffering/loading/paused.
    if (_highFreqPosSub == null &&
        wordPositionMsListenable.hasListeners &&
        !_isLoadingSource &&
        _player.processingState == ProcessingState.ready &&
        _player.playing) {
      wordPositionMsListenable.value = pos.inMilliseconds;
    }
    final sec = pos.inSeconds;
    if (sec != _lastNotifiedSec) {
      _lastNotifiedSec = sec;
      positionListenable.value = pos;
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
    // Persist a compact 30-track window around currentIndex to keep SharedPreferences tiny.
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
        await _player.pause();
        await _player.seek(Duration.zero);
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
    _eventSub.cancel();
    _errSub.cancel();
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
