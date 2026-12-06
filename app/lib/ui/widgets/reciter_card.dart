import 'package:flutter/material.dart';
import '../../core/models.dart';
import '../theme.dart';

class ReciterPosterCard extends StatefulWidget {
  final Reciter reciter;
  final AppLang lang;
  final bool isPlaying;
  final bool isFavorite;
  final bool isAllDownloaded;
  final VoidCallback onOpen;
  final VoidCallback onQuickPlay;
  final VoidCallback onToggleFavorite;

  const ReciterPosterCard({
    super.key,
    required this.reciter,
    required this.lang,
    required this.isPlaying,
    required this.isFavorite,
    required this.isAllDownloaded,
    required this.onOpen,
    required this.onQuickPlay,
    required this.onToggleFavorite,
  });

  @override
  State<ReciterPosterCard> createState() => _ReciterPosterCardState();
}

class _ReciterPosterCardState extends State<ReciterPosterCard> {
  bool _hovered = false;

  @override
  Widget build(BuildContext context) {
    final (topColor, bottomColor) = AppTheme.paletteForSlug(widget.reciter.slug);
    final isAr = widget.lang == AppLang.ar;
    final arabicTitle = widget.reciter.nameAr.trim().isNotEmpty
        ? widget.reciter.nameAr
        : widget.reciter.nameEn;
    final subtitle = [
      if (widget.reciter.displayCountry(widget.lang).isNotEmpty)
        widget.reciter.displayCountry(widget.lang),
      '${widget.reciter.surahTotal} ${isAr ? 'سورة' : 'Surahs'}',
    ].join(' · ');

    return RepaintBoundary(
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => setState(() => _hovered = true),
        onExit: (_) => setState(() => _hovered = false),
        child: GestureDetector(
          onTap: widget.onOpen,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Container(
                  width: double.infinity,
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(20),
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: [topColor, bottomColor],
                    ),
                    border: widget.isPlaying
                        ? Border.all(
                            color: const Color(0xFFE5C16C),
                            width: 1.8,
                          )
                        : (_hovered
                            ? Border.all(
                                color: Colors.white.withValues(alpha: 0.28),
                                width: 1.0,
                              )
                            : null),
                    // Zero Gaussian shadow blur and zero GPU ClipRRect on scrolling poster cards.
                  ),
                  child: Stack(
                      children: [
                        Positioned.fill(
                          child: Container(
                            margin: const EdgeInsets.all(9),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(13),
                              border: Border.all(
                                color: const Color(0x36E5C16C),
                                width: 0.9,
                              ),
                            ),
                          ),
                        ),
                        if (widget.reciter.recommended)
                          PositionedDirectional(
                            top: 16,
                            start: 16,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 3.5,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(0x4D000000),
                                borderRadius: BorderRadius.circular(999),
                                border: Border.all(
                                  color: const Color(0x77E5C16C),
                                  width: 0.7,
                                ),
                              ),
                              child: Text(
                                isAr ? 'موصى به' : 'RECOMMENDED',
                                style: TextStyle(
                                  color: const Color(0xFFF0D58A),
                                  fontSize: isAr ? 10.5 : 9,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: isAr ? 0 : 0.8,
                                ),
                              ),
                            ),
                          ),
                        PositionedDirectional(
                          top: 14,
                          end: 14,
                          child: Material(
                            color: Colors.black.withValues(alpha: 0.30),
                            shape: const CircleBorder(),
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: widget.onToggleFavorite,
                              child: SizedBox(
                                width: 34,
                                height: 34,
                                child: Icon(
                                  widget.isFavorite
                                      ? Icons.favorite_rounded
                                      : Icons.favorite_border_rounded,
                                  color: widget.isFavorite
                                      ? const Color(0xFFFF6B7A)
                                      : Colors.white.withValues(alpha: 0.85),
                                  size: 18,
                                ),
                              ),
                            ),
                          ),
                        ),
                        Center(
                          child: Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 16),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  arabicTitle,
                                  textAlign: TextAlign.center,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: AppTheme.arabicCalligraphy(
                                    color: Colors.white,
                                    fontSize: 23,
                                    fontWeight: FontWeight.w700,
                                    height: 1.35,
                                  ),
                                ),

                              ],
                            ),
                          ),
                        ),
                        PositionedDirectional(
                          end: 14,
                          bottom: 14,
                          child: Material(
                            color: Colors.white,
                            shape: const CircleBorder(),
                            elevation: 0,
                            child: InkWell(
                              customBorder: const CircleBorder(),
                              onTap: widget.onQuickPlay,
                              child: SizedBox(
                                width: 38,
                                height: 38,
                                child: Icon(
                                  widget.isPlaying
                                      ? Icons.pause_rounded
                                      : Icons.play_arrow_rounded,
                                  color: const Color(0xFF0E1B16),
                                  size: 22,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                ),
              ),
            const SizedBox(height: 10),
            Row(
              children: [
                Flexible(
                  child: Text(
                    widget.reciter.displayName(widget.lang),
                    style: Theme.of(context).textTheme.titleSmall,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                if (widget.isAllDownloaded) ...[
                  const SizedBox(width: 4),
                  Icon(
                    Icons.offline_pin_rounded,
                    size: 14,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                ],
              ],
            ),
            const SizedBox(height: 2),
            Text(
              subtitle,
              style: Theme.of(context).textTheme.bodySmall,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
      ),
    );
  }
}


class PureAudioBanner extends StatelessWidget {
  final bool isAr;

  const PureAudioBanner({super.key, required this.isAr});

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 168),
          child: Stack(
            alignment: Alignment.center,
            children: [
              Positioned.fill(
                child: Image.asset(
                  'assets/hero_garden.jpg',
                  filterQuality: FilterQuality.medium,
                  isAntiAlias: true,
                  fit: BoxFit.cover,
                  alignment: Alignment.center,
                  cacheWidth: 1080,
                ),
              ),
              const Positioned.fill(
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [
                        Color(0x47031611),
                        Color(0x8C031611),
                        Color(0xCC031410),
                      ],
                      stops: [0.0, 0.52, 1.0],
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 22),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      isAr ? 'القرآن العظيم' : 'The Great Quran',
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                            color: Colors.white,
                            fontSize: isAr ? 25 : 23,
                            fontWeight: FontWeight.w700,
                            letterSpacing: isAr ? 0 : -0.4,
                            height: 1.25,
                            shadows: const [
                              Shadow(
                                color: Color(0x66000000),
                                blurRadius: 12,
                                offset: Offset(0, 2),
                              ),
                            ],
                          ),
                    ),
                    const SizedBox(height: 8),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 440),
                      child: Text(
                        isAr
                            ? 'تلاوات مطهّرة بلا صدى ولا ضوضاء، لتستمع بخشوع وهدوء'
                            : 'Clean, natural recitations—free of echo, noise, and audio effects',
                        textAlign: TextAlign.center,
                        maxLines: 3,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                              color: Colors.white.withValues(alpha: 0.88),
                              fontSize: 13.5,
                              fontWeight: FontWeight.w400,
                              height: 1.5,
                            ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
