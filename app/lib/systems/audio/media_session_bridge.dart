import 'dart:ui' show Color;
import 'package:audio_service/audio_service.dart';
import 'package:flutter/foundation.dart';
import '../../core/models.dart';
import 'audio_system.dart';
import '../platform/diagnostics.dart';

typedef RecentTracksReader = List<PlaybackTrack> Function();

/// Isolated OS Lock-Screen, Notification, Headset & Android Auto / CarPlay Bridge.
/// - Guaranteed single notification instance (singleton guard)
/// - Swipeable away when paused (`androidNotificationOngoing: false`, `androidStopForegroundOnPause: true`)
/// - Continues seamlessly in background and on lock screen while playing
/// - Updates duration on MediaItem so the lock-screen & notification seek bar is accurate
class MediaSessionBridge extends BaseAudioHandler with SeekHandler {
  static const _rootId = 'root';
  static const _recentId = 'recent';
  static MediaSessionBridge? _instance;

  final AudioSystem _audio;
  final AppLang Function() _readLang;
  final RecentTracksReader? _readRecent;
  final Uri? _artUri;

  String? _lastMediaId;
  AppLang? _lastLang;
  Duration _lastDuration = Duration.zero;
  PlaybackStatus? _lastStatus;
  bool? _lastPlaying;
  bool? _lastHasPrev;
  bool? _lastHasNext;
  Duration _lastPublishedPos = Duration.zero;
  DateTime _lastPublishedAt = DateTime.fromMillisecondsSinceEpoch(0);

  // Finamp guard: ignore spurious play/pause events fired by some Bluetooth
  // headsets within 60ms of a double-tap skip gesture.
  static const Duration _skipPlayPauseGuardWindow = Duration(milliseconds: 60);
  DateTime? _lastSkipCommandAt;

  bool get _shouldIgnorePlayPauseAfterSkip {
    final ts = _lastSkipCommandAt;
    if (ts == null) return false;
    return DateTime.now().difference(ts) <= _skipPlayPauseGuardWindow;
  }

  MediaSessionBridge._(this._audio, this._readLang, this._readRecent, this._artUri) {
    _audio.addListener(_syncFromAudioSystem);
    _syncFromAudioSystem();
  }

  static Future<MediaSessionBridge?> attach({
    required AudioSystem audio,
    required AppLang Function() readLang,
    RecentTracksReader? readRecent,
    Uri? artUri,
    LogSystem? log,
  }) async {
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.windows) {
      log?.info('MEDIA', 'Skipping audio_service on Windows (direct playback active)');
      return null;
    }
    if (_instance != null) return _instance;

    try {
      final handler = await AudioService.init<MediaSessionBridge>(
        builder: () => MediaSessionBridge._(audio, readLang, readRecent, artUri),
        config: const AudioServiceConfig(
          androidNotificationChannelId: 'app.listen2quran.audio',
          androidNotificationChannelName: 'Listen2Quran',
          androidNotificationChannelDescription: 'Quran audio playback controls',
          androidNotificationOngoing: false,
          androidStopForegroundOnPause: true,
          androidNotificationClickStartsActivity: true,
          androidShowNotificationBadge: false,
          notificationColor: Color(0xFF0F5144),
          preloadArtwork: false,
          fastForwardInterval: Duration(seconds: 10),
          rewindInterval: Duration(seconds: 10),
          artDownscaleWidth: 300,
          artDownscaleHeight: 300,
        ),
      );
      _instance = handler;
      log?.info('MEDIA', 'Single lock-screen & swipeable notification bridge initialized');
      return handler;
    } catch (e) {
      log?.warn('MEDIA', 'audio_service init skipped: $e');
      return null;
    }
  }

  void _syncFromAudioSystem() {
    final track = _audio.currentTrack;
    if (track == null) return;
    // Never spawn a ghost OS notification on cold start before the user plays audio.
    if (!_audio.hasActiveSession && !_audio.isPlaying && !_audio.isBuffering && _lastMediaId == null) {
      return;
    }

    final dur = _audio.duration;
    final lang = _readLang();
    final trackChanged = track.saveKey != _lastMediaId || lang != _lastLang;
    final durChanged = dur > Duration.zero && dur != _lastDuration;

    if (trackChanged || durChanged) {
      _lastMediaId = track.saveKey;
      _lastLang = lang;
      _lastDuration = dur;
      mediaItem.add(
        MediaItem(
          id: track.saveKey,
          title: track.title(lang),
          artist: track.subtitle(lang),
          album: lang == AppLang.ar ? 'القرآن العظيم' : 'Listen2Quran',
          artUri: _artUri,
          duration: dur > Duration.zero ? dur : null,
        ),
      );
    }

    final status = _audio.status;
    final playing = _audio.isPlaying;
    final hasPrev = _audio.hasPrevious;
    final hasNext = _audio.hasNext;

    final pos = _audio.position;
    final now = DateTime.now();
    final elapsedMs = now.difference(_lastPublishedAt).inMilliseconds;
    final expectedPosMs = _lastPlaying == true
        ? _lastPublishedPos.inMilliseconds + elapsedMs
        : _lastPublishedPos.inMilliseconds;
    final seekJumped = (pos.inMilliseconds - expectedPosMs).abs() > 2000;

    // Deduplicate identical state broadcasts while still syncing lock-screen scrub jumps.
    if (!trackChanged &&
        !durChanged &&
        !seekJumped &&
        status == _lastStatus &&
        playing == _lastPlaying &&
        hasPrev == _lastHasPrev &&
        hasNext == _lastHasNext) {
      return;
    }
    _lastStatus = status;
    _lastPlaying = playing;
    _lastHasPrev = hasPrev;
    _lastHasNext = hasNext;
    _lastPublishedPos = pos;
    _lastPublishedAt = now;

    final controls = <MediaControl>[
      if (hasPrev) MediaControl.skipToPrevious else MediaControl.rewind,
      playing ? MediaControl.pause : MediaControl.play,
      if (hasNext) MediaControl.skipToNext else MediaControl.fastForward,
      MediaControl.stop,
    ];

    playbackState.add(
      PlaybackState(
        controls: controls,
        systemActions: {
          MediaAction.seek,
          MediaAction.seekForward,
          MediaAction.seekBackward,
          MediaAction.playPause,
          MediaAction.stop,
          if (hasNext) MediaAction.skipToNext,
          if (hasPrev) MediaAction.skipToPrevious,
        },
        androidCompactActionIndices: const [0, 1, 2],
        processingState: _mapStatus(status),
        playing: playing,
        updatePosition: _audio.position,
        bufferedPosition: _audio.bufferedPosition,
        speed: playing ? 1.0 : 0.0,
      ),
    );
  }

  /// Android Auto / CarPlay browsable hierarchy: Root -> Recently Played.
  @override
  Future<List<MediaItem>> getChildren(
    String parentMediaId, [
    Map<String, dynamic>? options,
  ]) async {
    final lang = _readLang();
    if (parentMediaId == _rootId || parentMediaId == AudioService.browsableRootId) {
      return [
        MediaItem(
          id: _recentId,
          title: lang == AppLang.ar ? 'الاستماع الأخير' : 'Recently Played',
          playable: false,
        ),
      ];
    }
    if (parentMediaId == _recentId) {
      final recent = _readRecent?.call() ?? const <PlaybackTrack>[];
      return recent
          .map(
            (t) => MediaItem(
              id: t.saveKey,
              title: t.title(lang),
              artist: t.subtitle(lang),
              album: lang == AppLang.ar ? 'القرآن العظيم' : 'Listen2Quran',
              artUri: _artUri,
              playable: true,
            ),
          )
          .toList(growable: false);
    }
    return const [];
  }

  @override
  Future<void> playFromMediaId(
    String mediaId, [
    Map<String, dynamic>? extras,
  ]) async {
    final recent = _readRecent?.call() ?? const <PlaybackTrack>[];
    final idx = recent.indexWhere((t) => t.saveKey == mediaId);
    if (idx >= 0) {
      await _audio.playQueue(recent, startIndex: idx, resumeSavedPosition: true);
    }
  }

  AudioProcessingState _mapStatus(PlaybackStatus status) {
    switch (status) {
      case PlaybackStatus.idle:
        return AudioProcessingState.idle;
      case PlaybackStatus.loading:
      case PlaybackStatus.reconnecting:
        return AudioProcessingState.loading;
      case PlaybackStatus.buffering:
        return AudioProcessingState.buffering;
      case PlaybackStatus.playing:
      case PlaybackStatus.paused:
        return AudioProcessingState.ready;
      case PlaybackStatus.completed:
        return AudioProcessingState.completed;
      case PlaybackStatus.error:
        return AudioProcessingState.error;
    }
  }

  @override
  Future<void> play() async {
    if (_shouldIgnorePlayPauseAfterSkip) return;
    await _audio.play();
  }

  @override
  Future<void> pause() async {
    if (_shouldIgnorePlayPauseAfterSkip) return;
    await _audio.pause();
  }

  @override
  Future<void> stop() async {
    await _audio.stop();
    // Reset cached metadata so replaying the same surah after swiping away
    // the notification always re-publishes fresh title, artwork, and duration.
    _lastMediaId = null;
    _lastLang = null;
    _lastDuration = Duration.zero;
    _lastStatus = null;
    _lastPlaying = null;
    _lastHasPrev = null;
    _lastHasNext = null;
    playbackState.add(
      playbackState.value.copyWith(
        controls: const [],
        playing: false,
        processingState: AudioProcessingState.idle,
        speed: 0.0,
      ),
    );
    await super.stop();
  }

  @override
  Future<void> onNotificationDeleted() async {
    await stop();
    await super.onNotificationDeleted();
  }

  @override
  Future<void> onTaskRemoved() async {
    // Keep playing in background if actively playing; clean up notification if paused.
    if (!_audio.isPlaying) {
      await stop();
    }
  }

  @override
  Future<void> seek(Duration position) async {
    await _audio.seek(position);
    _lastPublishedPos = position;
    _lastPublishedAt = DateTime.now();
    playbackState.add(
      playbackState.value.copyWith(updatePosition: position),
    );
  }

  @override
  Future<void> fastForward() => _audio.skipBy(const Duration(seconds: 10));

  @override
  Future<void> rewind() => _audio.skipBy(const Duration(seconds: -10));

  @override
  Future<void> skipToNext() {
    _lastSkipCommandAt = DateTime.now();
    return _audio.next();
  }

  @override
  Future<void> skipToPrevious() {
    _lastSkipCommandAt = DateTime.now();
    return _audio.previous();
  }

  void refreshMetadata() {
    _syncFromAudioSystem();
  }

  void detach() {
    _audio.removeListener(_syncFromAudioSystem);
    if (identical(_instance, this)) {
      _instance = null;
    }
  }
}
