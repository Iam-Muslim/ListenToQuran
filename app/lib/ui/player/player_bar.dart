import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../theme.dart';
import 'now_playing_screen.dart';

class PlayerBar extends StatelessWidget {
  const PlayerBar({super.key});

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final audio = services.audio;
    final storage = services.storage;

    return RepaintBoundary(
      child: ListenableBuilder(
        listenable: audio,
        builder: (context, _) {
        final track = audio.currentTrack;
        if (track == null) return const SizedBox.shrink();

        final lang = storage.lang;
        final isRtl = Directionality.of(context) == TextDirection.rtl;

        final scheme = Theme.of(context).colorScheme;
        final isDark = Theme.of(context).brightness == Brightness.dark;
        final (reciterTop, _) = AppTheme.paletteForSlug(track.reciterSlug);
        final baseBg = isDark ? const Color(0xFF18181E) : const Color(0xFFFFFFFF);
        final tintedBg =
            Color.lerp(baseBg, reciterTop, isDark ? 0.26 : 0.07) ?? baseBg;

        void openFullPlayer() => NowPlayingSheet.open(context);

        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 760),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
              child: GestureDetector(
                onTap: openFullPlayer,
                onVerticalDragEnd: (details) {
                  if ((details.primaryVelocity ?? 0) < -240) {
                    openFullPlayer();
                  }
                },
                onHorizontalDragEnd: (details) {
                  final v = details.primaryVelocity ?? 0;
                  if (v.abs() < 240) return;
                  final forward = isRtl ? v > 0 : v < 0;
                  if (forward && audio.hasNext) {
                    audio.next();
                  } else if (!forward && audio.hasPrevious) {
                    audio.previous();
                  }
                },
                child: Container(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(22),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: isDark ? 0.38 : 0.10),
                        blurRadius: 14,
                        offset: const Offset(0, 5),
                      ),
                    ],
                  ),
                  child: ClipRRect(
                    borderRadius: BorderRadius.circular(22),
                    child: Container(
                      decoration: BoxDecoration(
                        color: tintedBg.withValues(alpha: isDark ? 0.96 : 0.98),
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(
                          color: scheme.outlineVariant,
                          width: 0.9,
                        ),
                      ),
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Padding(
                              padding: const EdgeInsets.fromLTRB(10, 9, 10, 9),
                              child: Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(11),
                                    child: Image.asset(
                                      'assets/app_icon.png',
                                      filterQuality: FilterQuality.high,
                                      isAntiAlias: true,
                                      width: 44,
                                      height: 44,
                                      cacheWidth: 176,
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Row(
                                          children: [
                                            Flexible(
                                              child: Text(
                                                track.title(lang),
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .titleSmall
                                                    ?.copyWith(fontWeight: FontWeight.w700),
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                              ),
                                            ),
                                            if (audio.isPlayingOffline) ...[
                                              const SizedBox(width: 5),
                                              Icon(
                                                Icons.offline_pin_rounded,
                                                size: 14,
                                                color: scheme.primary,
                                              ),
                                            ],
                                          ],
                                        ),
                                        const SizedBox(height: 1),
                                        Text(
                                          track.subtitle(lang),
                                          style: Theme.of(context).textTheme.bodySmall,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ],
                                    ),
                                  ),
                                  if (audio.isBuffering)
                                    IconButton(
                                      onPressed: audio.togglePlayPause,
                                      icon: const SizedBox(
                                        width: 20,
                                        height: 20,
                                        child: CircularProgressIndicator(
                                          strokeWidth: 2,
                                        ),
                                      ),
                                    )
                                  else
                                    IconButton(
                                      onPressed: audio.togglePlayPause,
                                      icon: AnimatedSwitcher(
                                        duration: const Duration(milliseconds: 150),
                                        transitionBuilder: (child, anim) =>
                                            ScaleTransition(scale: anim, child: child),
                                        child: Icon(
                                          audio.isPlaying
                                              ? Icons.pause_rounded
                                              : Icons.play_arrow_rounded,
                                          key: ValueKey(audio.isPlaying),
                                          size: 28,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                            ValueListenableBuilder<Duration>(
                              valueListenable: audio.positionListenable,
                              builder: (_, pos, __) {
                                final maxMs = audio.duration.inMilliseconds;
                                final frac = maxMs > 0
                                    ? (pos.inMilliseconds / maxMs).clamp(0.0, 1.0)
                                    : 0.0;
                                return Directionality(
                                  textDirection: TextDirection.ltr,
                                  child: Align(
                                    alignment: Alignment.centerLeft,
                                    child: FractionallySizedBox(
                                      widthFactor: frac,
                                      child: Container(
                                        height: 2.5,
                                        decoration: BoxDecoration(
                                          color: scheme.primary,
                                          borderRadius: BorderRadius.circular(2),
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                            ),
                          ],
                        ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        },
      ),
    );
  }
}
