import 'dart:async';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../sheets/player_modals.dart';
import 'quran_timeline_bar.dart';
import '../theme.dart';

class NowPlayingSheet extends StatefulWidget {
  const NowPlayingSheet({super.key});

  static bool _isOpen = false;

  /// Opens the full-screen Now Playing window with a smooth bottom-to-top slide,
  /// guarded so rapid taps never stack duplicate player routes.
  static void open(BuildContext context) {
    if (_isOpen || !context.mounted) return;
    _isOpen = true;
    Navigator.of(context, rootNavigator: true)
        .push<void>(
          PageRouteBuilder<void>(
            transitionDuration: const Duration(milliseconds: 280),
            reverseTransitionDuration: const Duration(milliseconds: 220),
            pageBuilder: (_, __, ___) => const NowPlayingSheet(),
            transitionsBuilder: (_, animation, __, child) {
              final curved = CurvedAnimation(
                parent: animation,
                curve: Curves.easeOutCubic,
                reverseCurve: Curves.easeInCubic,
              );
              return SlideTransition(
                position: Tween<Offset>(
                  begin: const Offset(0, 1),
                  end: Offset.zero,
                ).animate(curved),
                child: child,
              );
            },
          ),
        )
        .whenComplete(() => _isOpen = false);
  }

  @override
  State<NowPlayingSheet> createState() => _NowPlayingSheetState();
}

class _NowPlayingSheetState extends State<NowPlayingSheet> {
  bool _showQueue = false;
  bool _showTimeline = true;
  bool _focusMode = false;
  final ValueNotifier<double?> _dragValueMs = ValueNotifier<double?>(null);
  final GlobalKey _timelineKey = GlobalKey();
  String? _timingKey;
  Future<SurahTimingData?>? _timingFuture;
  bool _timingLoaded = false;
  int _timingRetryAttempt = 0;
  Timer? _timingRetryTimer;
  StreamSubscription<List<ConnectivityResult>>? _connSub;
  AppServices? _lastServices;
  PlaybackTrack? _lastTrack;

  @override
  void initState() {
    super.initState();
    try {
      _connSub = Connectivity().onConnectivityChanged.listen((results) {
        final hasNet = results.any((r) => r != ConnectivityResult.none);
        if (hasNet && mounted && !_timingLoaded && _lastServices != null && _lastTrack != null) {
          _lastServices!.timing.resetCircuitBreakers();
          _timingRetryTimer?.cancel();
          _timingRetryAttempt = 0;
          _startTimingFetch(_lastServices!, _lastTrack!, force: true);
        }
      });
    } catch (_) {}
  }

  @override
  void dispose() {
    _dragValueMs.dispose();
    _timingRetryTimer?.cancel();
    _connSub?.cancel();
    super.dispose();
  }

  void _ensureTimingLoaded(AppServices services, PlaybackTrack track) {
    _lastServices = services;
    _lastTrack = track;
    final key = '${track.reciterSlug}_${track.timingBaseUrl}_${track.surahNumber}';
    if (_timingKey == key && _timingFuture != null) return;
    _timingKey = key;
    _timingLoaded = false;
    _timingRetryAttempt = 0;
    _timingRetryTimer?.cancel();
    _startTimingFetch(services, track, force: false);
  }

  void _startTimingFetch(AppServices services, PlaybackTrack track, {required bool force}) {
    final key = '${track.reciterSlug}_${track.timingBaseUrl}_${track.surahNumber}';
    final future = services.timing.fetchSurahTiming(
      reciterSlug: track.reciterSlug,
      timingBaseUrl: track.timingBaseUrl,
      surahNumber: track.surahNumber,
    );
    _timingFuture = future;
    if (force && mounted) {
      setState(() {});
    }
    future.then((data) {
      if (!mounted || _timingKey != key) return;
      if (data != null && data.ayahs.isNotEmpty) {
        _timingLoaded = true;
        _timingRetryAttempt = 0;
        _timingRetryTimer?.cancel();
        return;
      }
      // API temporarily unavailable -> schedule calm capped background probe (15s -> 30s -> 60s)
      // unless the server explicitly returned HTTP 404 (permanently unavailable).
      if (services.timing.isPermanentlyUnavailable(
        reciterSlug: track.reciterSlug,
        timingBaseUrl: track.timingBaseUrl,
        surahNumber: track.surahNumber,
      )) {
        return;
      }
      if (_timingRetryAttempt >= 4) return;
      _timingRetryAttempt++;
      final delaySec = _timingRetryAttempt == 1
          ? 15
          : (_timingRetryAttempt == 2 ? 30 : 60);
      _timingRetryTimer?.cancel();
      _timingRetryTimer = Timer(Duration(seconds: delaySec), () {
        if (!mounted || _timingKey != key || _timingLoaded) return;
        _startTimingFetch(services, track, force: true);
      });
    });
  }

  String _fmt(Duration d) {
    final h = d.inHours;
    final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
    final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
    return h > 0 ? '$h:$m:$s' : '$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final audio = services.audio;
    final storage = services.storage;

    return ListenableBuilder(
      listenable: audio,
      builder: (context, _) {
        final track = audio.currentTrack;
        if (track == null) return const Scaffold(backgroundColor: Color(0xFF0A0A0D));

        final lang = storage.lang;
        final l10n = AppStrings(lang);
        final (topColor, bottomColor) = AppTheme.paletteForSlug(track.reciterSlug);

        final hasSleep =
            audio.sleepRemaining != null || audio.stopAfterCurrentSurah;
        final hasTimeline =
            !_focusMode && !_showQueue && _showTimeline && track.timingBaseUrl.isNotEmpty;
        final hasFocusTimeline = _focusMode && track.timingBaseUrl.isNotEmpty;
        if (hasTimeline || hasFocusTimeline) {
          _ensureTimingLoaded(services, track);
        }
        final screen = MediaQuery.sizeOf(context);
        final hPad = screen.width < 360 ? 18.0 : 26.0;
        final isCompactLandscape = screen.height < 520;
        final artByW = (screen.width * 0.45).clamp(72.0, 196.0);
        final artByH = (screen.height * 0.20).clamp(72.0, 196.0);
        final artSize = artByW < artByH ? artByW : artByH;

        return PopScope(
          canPop: !_showQueue,
          onPopInvokedWithResult: (didPop, _) {
            if (!didPop && _showQueue) {
              setState(() => _showQueue = false);
            }
          },
          child: Scaffold(
          backgroundColor: _focusMode ? Colors.black : const Color(0xFF0A0A0D),
          body: Container(
            width: double.infinity,
            height: double.infinity,
            decoration: BoxDecoration(
              color: _focusMode ? Colors.black : null,
              gradient: _focusMode
                  ? null
                  : LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        topColor,
                        bottomColor,
                        const Color(0xFF0A0A0D),
                      ],
                      stops: const [0.0, 0.45, 1.0],
                    ),
            ),
            child: SafeArea(
              maintainBottomViewPadding: true,
              minimum: EdgeInsets.only(
                top: MediaQuery.viewPaddingOf(context).top,
                left: MediaQuery.viewPaddingOf(context).left,
                right: MediaQuery.viewPaddingOf(context).right,
              ),
              child: Padding(
                padding: EdgeInsets.fromLTRB(hPad, 8, hPad, 18),
                child: Column(
                  children: [
                    Row(
                      children: [
                        IconButton(
                          tooltip: l10n.isAr ? 'رجوع' : 'Back',
                          icon: Icon(
                            Icons.arrow_back_rounded,
                            color: Colors.white.withValues(
                              alpha: _focusMode ? 0.30 : 0.85,
                            ),
                            size: 22,
                          ),
                          onPressed: () {
                            if (_showQueue) {
                              setState(() => _showQueue = false);
                            } else {
                              Navigator.of(context).maybePop();
                            }
                          },
                        ),
                        const Spacer(),
                        if (!_focusMode) ...[
                          Tooltip(
                            message: l10n.isAr ? 'تغيير اللون' : 'Change Color',
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: () {
                                final nextIdx =
                                    AppTheme.cyclePaletteForSlug(track.reciterSlug);
                                storage.setReciterColorIndex(track.reciterSlug, nextIdx);
                                setState(() {});
                              },
                              child: SizedBox(
                                width: 36,
                                height: 36,
                                child: Icon(
                                  Icons.palette_outlined,
                                  color: Colors.white.withValues(alpha: 0.78),
                                  size: 21,
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(width: 6),
                        ],
                        Tooltip(
                          message: l10n.isAr ? 'وضع التركيز' : 'Focus Mode',
                          child: InkWell(
                            customBorder: const CircleBorder(),
                            onTap: () => setState(() {
                              _focusMode = !_focusMode;
                              if (_focusMode) {
                                _showQueue = false;
                              }
                            }),
                            child: Container(
                              width: 36,
                              height: 36,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                shape: BoxShape.circle,
                                color: _focusMode
                                    ? const Color(0x1AE5C16C)
                                    : Colors.transparent,
                                border: _focusMode
                                    ? Border.all(
                                        color: const Color(0x4DE5C16C),
                                        width: 0.9,
                                      )
                                    : null,
                              ),
                              child: Icon(
                                _focusMode
                                    ? Icons.center_focus_strong_rounded
                                    : Icons.center_focus_weak_rounded,
                                color: _focusMode
                                    ? const Color(0x99E5C16C)
                                    : Colors.white.withValues(alpha: 0.78),
                                size: 22,
                              ),
                            ),
                          ),
                        ),
                        ],
                      ),
                      if (hasSleep) ...[
                        const SizedBox(height: 12),
                        ValueListenableBuilder<Duration?>(
                          valueListenable: audio.sleepRemainingListenable,
                          builder: (_, liveRem, __) {
                            final rem = liveRem ?? audio.sleepRemaining;
                            return GestureDetector(
                              onTap: () => openSleepTimerSheet(context),
                              child: Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 5,
                                ),
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.12),
                                  borderRadius: BorderRadius.circular(99),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const Icon(
                                      Icons.timer_rounded,
                                      size: 14,
                                      color: Color(0xFFE5C16C),
                                    ),
                                    const SizedBox(width: 6),
                                    Text(
                                      rem != null
                                          ? _fmt(rem)
                                          : (l10n.isAr ? 'نهاية السورة' : 'End of Surah'),
                                      style: const TextStyle(
                                        color: Colors.white,
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        fontFeatures: [FontFeature.tabularFigures()],
                                      ),
                                    ),
                                    const SizedBox(width: 5),
                                    Icon(
                                      Icons.close_rounded,
                                      size: 13,
                                      color: Colors.white.withValues(alpha: 0.65),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                      ] else
                        const SizedBox(height: 14),
                      if (_focusMode) ...[
                        const Spacer(),
                        if (hasFocusTimeline)
                          SizedBox(
                            height: 104,
                            width: double.infinity,
                            child: OverflowBox(
                              maxWidth: screen.width,
                              minWidth: screen.width,
                              child: QuranTimelineBar(
                                key: _timelineKey,
                                width: screen.width,
                                fontSize: 38.0,
                                barHeight: 104.0,
                                initialTimingData: services.timing.getCachedTimingSync(reciterSlug: track.reciterSlug, timingBaseUrl: track.timingBaseUrl, surahNumber: track.surahNumber),
                                    timingFuture: _timingFuture,
                                wordPositionMsListenable: audio.wordPositionMsListenable,
                                onTrackingChanged: audio.setWordTrackingActive,
                                onTapWord: (ms) =>
                                    audio.seek(Duration(milliseconds: ms + 15)),
                              ),
                            ),
                          ),
                        const Spacer(),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              IconButton(
                                color: const Color(0x52F5F2EA),
                                disabledColor: Colors.white10,
                                iconSize: 28,
                                icon: const Icon(Icons.skip_previous_rounded),
                                onPressed: audio.hasPrevious ? audio.previous : null,
                              ),
                              const SizedBox(width: 22),
                              Material(
                                color: Colors.white.withValues(alpha: 0.06),
                                shape: CircleBorder(
                                  side: BorderSide(
                                    color: Colors.white.withValues(alpha: 0.10),
                                    width: 0.9,
                                  ),
                                ),
                                child: InkWell(
                                  customBorder: const CircleBorder(),
                                  onTap: audio.togglePlayPause,
                                  child: SizedBox(
                                    width: 56,
                                    height: 56,
                                    child: audio.isBuffering
                                        ? const Center(
                                            child: SizedBox(
                                              width: 22,
                                              height: 22,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2.2,
                                                color: Color(0xCCF5F2EA),
                                              ),
                                            ),
                                          )
                                        : Icon(
                                            audio.isPlaying
                                                ? Icons.pause_rounded
                                                : Icons.play_arrow_rounded,
                                            color: const Color(0x8CF5F2EA),
                                            size: 26,
                                          ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 22),
                              IconButton(
                                color: const Color(0x52F5F2EA),
                                disabledColor: Colors.white10,
                                iconSize: 28,
                                icon: const Icon(Icons.skip_next_rounded),
                                onPressed: audio.hasNext ? audio.next : null,
                              ),
                            ],
                          ),
                          ),
                        ),
                        const Spacer(),
                      ] else if (!_showQueue) ...[
                        if (!isCompactLandscape) ...[
                          SizedBox(height: hasTimeline ? 8 : 20),
                          RepaintBoundary(
                            child: Container(
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(28),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.38),
                                    blurRadius: 20,
                                    offset: const Offset(0, 10),
                                  ),
                                ],
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(28),
                                child: Image.asset(
                                  'assets/app_icon.png',
                                  filterQuality: FilterQuality.medium,
                                  isAntiAlias: true,
                                  width: artSize,
                                  height: artSize,
                                  cacheWidth: 512,
                                ),
                              ),
                            ),
                          ),
                        ],
                        if (hasTimeline) ...[
                          const Spacer(flex: 2),
                          const SizedBox(height: 12),
                          SizedBox(
                            height: 84,
                            width: double.infinity,
                            child: OverflowBox(
                              maxWidth: screen.width,
                              minWidth: screen.width,
                              child: QuranTimelineBar(
                                key: _timelineKey,
                                width: screen.width,
                                fontSize: 31.0,
                                barHeight: 84.0,
                                initialTimingData: services.timing.getCachedTimingSync(reciterSlug: track.reciterSlug, timingBaseUrl: track.timingBaseUrl, surahNumber: track.surahNumber),
                                    timingFuture: _timingFuture,
                                wordPositionMsListenable: audio.wordPositionMsListenable,
                                onTrackingChanged: audio.setWordTrackingActive,
                                onTapWord: (ms) =>
                                    audio.seek(Duration(milliseconds: ms + 15)),
                              ),
                            ),
                          ),
                          const Spacer(flex: 2),
                          const SizedBox(height: 12),
                        ] else
                          const Spacer(),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.center,
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    track.title(lang),
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 24,
                                      fontWeight: FontWeight.w700,
                                      letterSpacing: l10n.isAr ? 0 : -0.5,
                                      height: l10n.isAr ? 1.35 : 1.15,
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                  const SizedBox(height: 4),
                                  GestureDetector(
                                    onTap: () => openReciterSwitcherSheet(context, track),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Flexible(
                                          child: Text(
                                            track.subtitle(lang),
                                            style: TextStyle(
                                              color: Colors.white.withValues(alpha: 0.78),
                                              fontSize: 15,
                                              fontWeight: FontWeight.w500,
                                            ),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                        ),
                                        const SizedBox(width: 4),
                                        Icon(
                                          Icons.keyboard_arrow_down_rounded,
                                          size: 18,
                                          color: Colors.white.withValues(alpha: 0.65),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (services.downloads.supportsOfflineStorage) ...[
                              const SizedBox(width: 12),
                              ListenableBuilder(
                                listenable: services.downloads,
                                builder: (_, __) {
                                  final isDownloaded =
                                      services.downloads.isDownloaded(track.saveKey);
                                  final progress =
                                      services.downloads.progressFor(track.saveKey);
                                  final isDownloading = progress != null;
                                  return Tooltip(
                                    message: isDownloaded
                                        ? (l10n.isAr
                                            ? 'محمّلة للاستماع بدون إنترنت'
                                            : 'Downloaded for offline listening')
                                        : isDownloading
                                            ? (l10n.isAr ? 'إلغاء التحميل' : 'Cancel Download')
                                            : (l10n.isAr
                                                ? 'تحميل للاستماع بدون إنترنت'
                                                : 'Download for offline'),
                                    child: Material(
                                      color: isDownloaded
                                          ? const Color(0x24E5C16C)
                                          : Colors.white.withValues(alpha: 0.10),
                                      shape: CircleBorder(
                                        side: BorderSide(
                                          color: isDownloaded
                                              ? const Color(0x66E5C16C)
                                              : Colors.white.withValues(alpha: 0.16),
                                          width: 1,
                                        ),
                                      ),
                                      clipBehavior: Clip.antiAlias,
                                      child: InkWell(
                                        customBorder: const CircleBorder(),
                                        onTap: () async {
                                          if (isDownloading) {
                                            services.downloads.cancelTrack(track.saveKey);
                                            return;
                                          }
                                          if (isDownloaded) {
                                            final ok = await showDialog<bool>(
                                              context: context,
                                              builder: (ctx) => AlertDialog(
                                                title: Text(
                                                  l10n.isAr
                                                      ? 'حذف السورة المحمّلة؟'
                                                      : 'Delete Downloaded Surah?',
                                                ),
                                                content: Text(
                                                  l10n.isAr
                                                      ? 'سيتم حذف النسخة المحفوظة من «${track.title(lang)}» وستحتاج للإنترنت لتشغيلها لاحقاً.'
                                                      : 'This removes the offline file for "${track.title(lang)}". You will need internet to stream it later.',
                                                ),
                                                actions: [
                                                  TextButton(
                                                    onPressed: () => Navigator.pop(ctx, false),
                                                    child: Text(l10n.isAr ? 'إلغاء' : 'Cancel'),
                                                  ),
                                                  FilledButton(
                                                    onPressed: () => Navigator.pop(ctx, true),
                                                    child: Text(l10n.isAr ? 'حذف' : 'Delete'),
                                                  ),
                                                ],
                                              ),
                                            );
                                            if (ok == true) {
                                              await services.downloads
                                                  .deleteDownload(track.saveKey);
                                            }
                                            return;
                                          }
                                          await services.downloads.downloadTrack(track);
                                        },
                                        child: SizedBox(
                                          width: 40,
                                          height: 40,
                                          child: Center(
                                            child: isDownloading
                                                ? Stack(
                                                    alignment: Alignment.center,
                                                    children: [
                                                      SizedBox(
                                                        width: 22,
                                                        height: 22,
                                                        child: CircularProgressIndicator(
                                                          value: progress > 0 ? progress : null,
                                                          strokeWidth: 2.2,
                                                          color: const Color(0xFFE5C16C),
                                                          backgroundColor: Colors.white24,
                                                        ),
                                                      ),
                                                      const Icon(
                                                        Icons.close_rounded,
                                                        size: 13,
                                                        color: Colors.white,
                                                      ),
                                                    ],
                                                  )
                                                : Icon(
                                                    isDownloaded
                                                        ? Icons.check_rounded
                                                        : Icons.download_rounded,
                                                    size: 20,
                                                    color: isDownloaded
                                                        ? const Color(0xFFE5C16C)
                                                        : Colors.white.withValues(alpha: 0.90),
                                                  ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  );
                                },
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 16),
                        Directionality(
                          textDirection: TextDirection.ltr,
                          child: Column(
                            children: [
                              ValueListenableBuilder<Duration>(
                                valueListenable: audio.positionListenable,
                                builder: (_, pos, __) => ValueListenableBuilder<double?>(
                                  valueListenable: _dragValueMs,
                                  builder: (_, dragMs, __) {
                                  final hasDuration = audio.duration.inMilliseconds > 0;
                                  final maxMs = hasDuration
                                      ? audio.duration.inMilliseconds.toDouble()
                                      : 1.0;
                                  final displayedMs = !hasDuration
                                      ? 0.0
                                      : (dragMs ?? pos.inMilliseconds.toDouble())
                                          .clamp(0.0, maxMs);
                                  final displayedPos =
                                      Duration(milliseconds: displayedMs.round());
                                  return Column(
                                    children: [
                                      SliderTheme(
                                        data: SliderTheme.of(context).copyWith(
                                          trackHeight: 4,
                                          activeTrackColor: Colors.white,
                                          inactiveTrackColor:
                                              Colors.white.withValues(alpha: 0.22),
                                          thumbColor: Colors.white,
                                          thumbShape: const RoundSliderThumbShape(
                                            enabledThumbRadius: 6,
                                          ),
                                        ),
                                        child: Slider(
                                          value: displayedMs,
                                          max: maxMs,
                                          onChanged: hasDuration
                                              ? (v) => _dragValueMs.value = v
                                              : null,
                                          onChangeEnd: hasDuration
                                              ? (v) {
                                                  _dragValueMs.value = null;
                                                  audio.seek(Duration(milliseconds: v.round()));
                                                }
                                              : null,
                                        ),
                                      ),
                                      Padding(
                                        padding:
                                            const EdgeInsets.symmetric(horizontal: 6),
                                        child: Row(
                                          mainAxisAlignment:
                                              MainAxisAlignment.spaceBetween,
                                          children: [
                                            Text(
                                              _fmt(displayedPos),
                                              style: TextStyle(
                                                color: Colors.white
                                                    .withValues(alpha: 0.65),
                                                fontSize: 12,
                                                fontFeatures: const [
                                                  FontFeature.tabularFigures(),
                                                ],
                                              ),
                                            ),
                                            Text(
                                              _fmt(audio.duration),
                                              style: TextStyle(
                                                color: Colors.white
                                                    .withValues(alpha: 0.65),
                                                fontSize: 12,
                                                fontFeatures: const [
                                                  FontFeature.tabularFigures(),
                                                ],
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  );
                                  },
                                ),
                              ),
                              const SizedBox(height: 14),
                              FittedBox(
                                fit: BoxFit.scaleDown,
                                child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                                children: [
                                  IconButton(
                                    color: Colors.white.withValues(alpha: 0.85),
                                    icon: const Icon(Icons.replay_10_rounded, size: 28),
                                    onPressed: () =>
                                        audio.skipBy(const Duration(seconds: -10)),
                                  ),
                                  IconButton(
                                    color: Colors.white,
                                    disabledColor: Colors.white24,
                                    icon: const Icon(
                                      Icons.skip_previous_rounded,
                                      size: 36,
                                    ),
                                    onPressed:
                                        audio.hasPrevious ? audio.previous : null,
                                  ),
                                  Material(
                                    color: Colors.white,
                                    shape: const CircleBorder(),
                                    elevation: 6,
                                    shadowColor: Colors.black45,
                                    child: InkWell(
                                      customBorder: const CircleBorder(),
                                      onTap: audio.togglePlayPause,
                                      child: SizedBox(
                                        width: 64,
                                        height: 64,
                                        child: audio.isBuffering
                                            ? const Center(
                                                child: SizedBox(
                                                  width: 26,
                                                  height: 26,
                                                  child: CircularProgressIndicator(
                                                    strokeWidth: 2.6,
                                                    color: Color(0xFF0E1412),
                                                  ),
                                                ),
                                              )
                                            : AnimatedSwitcher(
                                                duration: const Duration(milliseconds: 150),
                                                transitionBuilder: (child, anim) =>
                                                    ScaleTransition(scale: anim, child: child),
                                                child: Icon(
                                                  audio.isPlaying
                                                      ? Icons.pause_rounded
                                                      : Icons.play_arrow_rounded,
                                                  key: ValueKey(audio.isPlaying),
                                                  color: const Color(0xFF0E1412),
                                                  size: 38,
                                                ),
                                              ),
                                      ),
                                    ),
                                  ),
                                  IconButton(
                                    color: Colors.white,
                                    disabledColor: Colors.white24,
                                    icon: const Icon(Icons.skip_next_rounded, size: 36),
                                    onPressed: audio.hasNext ? audio.next : null,
                                  ),
                                  IconButton(
                                    color: Colors.white.withValues(alpha: 0.85),
                                    icon: const Icon(Icons.forward_10_rounded, size: 28),
                                    onPressed: () =>
                                        audio.skipBy(const Duration(seconds: 10)),
                                  ),
                                ],
                              ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 16),
                      ] else ...[
                        Row(
                          children: [
                            Text(
                              l10n.isAr ? 'قائمة التشغيل' : 'Up Next',
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 18,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const Spacer(),
                            TextButton(
                              onPressed: () => setState(() => _showQueue = false),
                              child: Text(
                                l10n.isAr ? 'تم' : 'Done',
                                style: const TextStyle(color: Color(0xFFE5C16C)),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Expanded(
                          child: ReorderableListView.builder(
                            buildDefaultDragHandles: false,
                            itemCount: audio.queue.length,
                            onReorderItem: audio.reorderQueue,
                            proxyDecorator: (child, index, animation) {
                              return Material(
                                color: const Color(0xEE1A1A20),
                                borderRadius: BorderRadius.circular(14),
                                elevation: 8,
                                child: child,
                              );
                            },
                            itemBuilder: (_, i) {
                              final item = audio.queue[i];
                              final active = i == audio.currentIndex;
                              return ReorderableDelayedDragStartListener(
                                key: ValueKey('${item.saveKey}_$i'),
                                index: i,
                                child: Dismissible(
                                  key: ValueKey('dismiss_${item.saveKey}_$i'),
                                  direction: DismissDirection.endToStart,
                                  onDismissed: (_) => audio.removeFromQueue(i),
                                  background: Container(
                                    decoration: BoxDecoration(
                                      color: Colors.redAccent.withValues(alpha: 0.3),
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    alignment: AlignmentDirectional.centerEnd,
                                    padding: const EdgeInsetsDirectional.only(end: 16),
                                    child: const Icon(
                                      Icons.delete_outline,
                                      color: Colors.white,
                                    ),
                                  ),
                                  child: Material(
                                    type: MaterialType.transparency,
                                    child: ListTile(
                                    dense: true,
                                    contentPadding: const EdgeInsetsDirectional.only(
                                      start: 8,
                                      end: 4,
                                    ),
                                    leading: Text(
                                      item.surahNumber.toString().padLeft(2, '0'),
                                      style: TextStyle(
                                        color: active
                                            ? const Color(0xFFE5C16C)
                                            : Colors.white54,
                                        fontWeight: FontWeight.w600,
                                        fontFeatures: const [
                                          FontFeature.tabularFigures(),
                                        ],
                                      ),
                                    ),
                                    title: Text(
                                      item.title(lang),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: active
                                            ? const Color(0xFFE5C16C)
                                            : Colors.white,
                                        fontWeight:
                                            active ? FontWeight.w700 : FontWeight.w500,
                                      ),
                                    ),
                                    subtitle: Text(
                                      item.subtitle(lang),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        color: Colors.white.withValues(alpha: 0.6),
                                      ),
                                    ),
                                    trailing: ReorderableDragStartListener(
                                      index: i,
                                      child: Padding(
                                        padding: const EdgeInsets.all(10),
                                        child: Icon(
                                          Icons.drag_handle_rounded,
                                          size: 20,
                                          color: Colors.white.withValues(alpha: 0.45),
                                        ),
                                      ),
                                    ),
                                    onTap: () => audio.jumpToIndex(i),
                                  ),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                        const SizedBox(height: 12),
                      ],
                      if (!_focusMode)
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: FittedBox(
                            fit: BoxFit.scaleDown,
                            child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              _PlayerActionButton(
                                tooltip: l10n.isAr ? 'تكرار' : 'Repeat',
                                icon: audio.repeatMode == PlaybackRepeatMode.one
                                    ? Icons.repeat_one_rounded
                                    : Icons.repeat_rounded,
                                active: audio.repeatMode != PlaybackRepeatMode.off,
                                onTap: audio.cycleRepeatMode,
                              ),
                              _PlayerActionButton(
                                tooltip: l10n.isAr ? 'مؤقت النوم' : 'Sleep Timer',
                                icon: hasSleep
                                    ? Icons.timer_rounded
                                    : Icons.timer_outlined,
                                active: hasSleep,
                                onTap: () => openSleepTimerSheet(context),
                              ),
                              if (track.timingBaseUrl.isNotEmpty)
                                _PlayerActionButton(
                                  tooltip: l10n.isAr ? 'شريط الكلمات' : 'Word Timeline',
                                  icon: Icons.auto_stories_rounded,
                                  active: _showTimeline && !_showQueue,
                                  onTap: () => setState(() {
                                    _showTimeline = !_showTimeline;
                                    if (_showTimeline) _showQueue = false;
                                  }),
                                ),
                              ListenableBuilder(
                                listenable: services.playlists,
                                builder: (_, __) {
                                  final isFav = services.playlists
                                      .isFavoriteTrack(track.saveKey);
                                  return _PlayerActionButton(
                                    tooltip: l10n.isAr ? 'المفضلة' : 'My Favorites',
                                    icon: isFav
                                        ? Icons.bookmark_rounded
                                        : Icons.bookmark_border_rounded,
                                    active: isFav,
                                    onTap: () => services.playlists
                                        .toggleFavoriteTrack(track, isAr: l10n.isAr),
                                  );
                                },
                              ),
                              _PlayerActionButton(
                                tooltip: l10n.isAr ? 'قائمة التشغيل' : 'Queue',
                                icon: Icons.queue_music_rounded,
                                active: _showQueue,
                                onTap: () => setState(() {
                                  _showQueue = !_showQueue;
                                }),
                              ),
                            ],
                          ),
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}


class _PlayerActionButton extends StatelessWidget {
  final String tooltip;
  final IconData icon;
  final bool active;
  final VoidCallback onTap;

  const _PlayerActionButton({
    required this.tooltip,
    required this.icon,
    required this.active,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    const activeColor = Color(0xFFE5C16C);
    return Tooltip(
      message: tooltip,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
          child: Icon(
            icon,
            size: 23,
            color: active ? activeColor : Colors.white.withValues(alpha: 0.84),
          ),
        ),
      ),
    );
  }
}
