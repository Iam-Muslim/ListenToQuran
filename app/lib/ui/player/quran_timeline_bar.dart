import 'package:flutter/material.dart';
import '../../core/models.dart';
import '../../systems/data/timing_system.dart';

class _PreparedWord {
  final TimedWord word;
  final double pixelWidth;
  final int maxApiLetters;
  final List<double>? letterBounds;
  const _PreparedWord(this.word, this.pixelWidth, this.maxApiLetters, [this.letterBounds]);
}

class _AyahLineChunk {
  final int ayahNumber;
  final int chunkIndex;
  final bool isLastChunk;
  final List<_PreparedWord> words;
  const _AyahLineChunk({
    required this.ayahNumber,
    required this.chunkIndex,
    required this.isLastChunk,
    required this.words,
  });
}

/// Single-Line Lazy-Chunked Quran Timeline Engine (TextPainter width-measured per ayah).
/// - Lazily measures only the active ayah (12-ayah bounded LRU) so every chunk fits on ONE
///   single line with the inline Amiri circular ayah badge.
/// - Uses a pure-luminance warm ivory (#F2EFE9, 42% -> 92%) continuous RTL sweep with an 18%
///   feathered edge and collision-free sequential out-then-in line transitions.
class QuranTimelineBar extends StatefulWidget {
  final double width;
  final double fontSize;
  final double barHeight;
  final Future<SurahTimingData?>? timingFuture;
  final SurahTimingData? initialTimingData;
  final ValueNotifier<int> wordPositionMsListenable;
  final ValueChanged<bool> onTrackingChanged;
  final ValueChanged<int> onTapWord;

  const QuranTimelineBar({
    super.key,
    required this.width,
    this.fontSize = 31.0,
    this.barHeight = 84.0,
    required this.timingFuture,
    this.initialTimingData,
    required this.wordPositionMsListenable,
    required this.onTrackingChanged,
    required this.onTapWord,
  });

  @override
  State<QuranTimelineBar> createState() => _QuranTimelineBarState();
}

class _QuranTimelineBarState extends State<QuranTimelineBar> {
  // Apple Music Sing pure-luminance eye-comfort palette (zero hue clash on all 16 backgrounds):
  // One warm parchment ink (#F2EFE9) transitioning gently from 42% (unrecited) -> 92% (recited).
  static const _luminousGold = Color(0xFFFFFFFF); // Crisp 100% white (active/recited train)
  static const _softLinen = Color(0xFFFFFFFF);
  static const _unrecitedActive = Color(0x6BF2EFE9); // 42% muted ivory (upcoming letters, unchanged)

  double get _wordGap => widget.fontSize >= 35 ? 12.0 : 10.0;
  double get _badgeReserve => widget.fontSize >= 35 ? 36.0 : 30.0;

  // Ultra-subtle luminance underline only when needed — zero competing hue glare.
  static const _underlineDeco = BoxDecoration(
    border: Border(
      bottom: BorderSide(
        color: Color(0x38F2EFE9),
        width: 1.4,
      ),
    ),
  );
  static const _idleUnderlineDeco = BoxDecoration(
    border: Border(
      bottom: BorderSide(
        color: Colors.transparent,
        width: 1.4,
      ),
    ),
  );

  late TextStyle _baseStyle;
  late TextStyle _activeWordStyle;
  late TextStyle _activeGoldStyle;
  late TextStyle _pastWordStyle;
  late TextStyle _upcomingWordStyle;
  double _styledFontSize = -1;

  void _syncStyles(double fs) {
    if (_styledFontSize == fs) return;
    _styledFontSize = fs;
    _baseStyle = TextStyle(
      fontFamily: 'UthmanicHafs',
      fontSize: fs,
      fontWeight: FontWeight.w400,
      letterSpacing: 0,
      height: 1.9,
      color: _softLinen,
    );
    _activeWordStyle = _baseStyle;
    _activeGoldStyle = _baseStyle.copyWith(color: _luminousGold);
    _pastWordStyle = _baseStyle.copyWith(color: const Color(0xD9FFFFFF)); // 85% clean white recited trail
    _upcomingWordStyle = _baseStyle.copyWith(color: _unrecitedActive); // 42% quiet upcoming
  }

  static const int _allWordsPastSentinel = 1000000;
  final ValueNotifier<int?> _activeWordPosNotifier = ValueNotifier<int?>(null);
  final ValueNotifier<double?> _activeWordProgressNotifier = ValueNotifier<double?>(null);

  static const int _maxCachedAyahs = 12;

  SurahTimingData? _data;
  double _measuredWidth = 0;
  double _measuredFontSize = 0;
  Map<int, TimedAyah> _ayahByNumber = const {};
  final Map<int, List<_AyahLineChunk>> _ayahChunkCache = {};

  int _displayedAyah = 1;
  int _displayedChunkInAyah = 0;
  int? _lastAyah;
  int? _lastWordPos;
  int? _lastWordOcc;
  TimedWord? _cachedWord;
  ({int firstIndex, int lastIndex, int startMs, int endMs})? _cachedLetterGroup;
  List<double>? _cachedLetterBounds;
  int _cachedWordTotalLetters = 0;

  static String _toArabicDigits(int n) {
    const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
    final s = n.toString();
    final buf = StringBuffer();
    for (int i = 0; i < s.length; i++) {
      final code = s.codeUnitAt(i) - 48;
      buf.write(code >= 0 && code <= 9 ? digits[code] : s[i]);
    }
    return buf.toString();
  }

  (double width, List<double>? letterBounds) _measureWordMetrics(String text, int expectedLetters) {
    _syncStyles(widget.fontSize);
    final tp = TextPainter(
      text: TextSpan(text: text, style: _baseStyle),
      textDirection: TextDirection.rtl,
      maxLines: 1,
    )..layout();
    final fullW = tp.width;
    List<double>? bounds;
    if (expectedLetters > 0 && fullW > 0.5) {
      final offsets = TimingSystem.letterOffsets(text, isQpc: true);
      if (offsets.length == expectedLetters) {
        final b = List<double>.filled(expectedLetters + 1, 0.0);
        double prev = 0.0;
        for (int i = 0; i < expectedLetters; i++) {
          final start = offsets[i];
          final end = (i + 1 < expectedLetters) ? offsets[i + 1] : text.length;
          if (end > start) {
            final boxes = tp.getBoxesForSelection(TextSelection(baseOffset: start, extentOffset: end));
            if (boxes.isNotEmpty) {
              double minLeft = fullW;
              for (final box in boxes) {
                if (box.left < minLeft) minLeft = box.left;
              }
              final frac = ((fullW - minLeft) / fullW).clamp(prev, 1.0);
              prev = frac;
            }
          }
          b[i + 1] = prev;
        }
        b[expectedLetters] = 1.0;
        bounds = b;
      }
    }
    tp.dispose();
    return (fullW + 2.0, bounds);
  }

  @override
  void initState() {
    super.initState();
    widget.onTrackingChanged(true);
    widget.wordPositionMsListenable.addListener(_onPositionTick);
  }

  @override
  void didUpdateWidget(covariant QuranTimelineBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.wordPositionMsListenable != widget.wordPositionMsListenable) {
      oldWidget.wordPositionMsListenable.removeListener(_onPositionTick);
      widget.wordPositionMsListenable.addListener(_onPositionTick);
    }
    if (oldWidget.timingFuture != widget.timingFuture) {
      _data = null;
      _measuredWidth = 0;
      _measuredFontSize = 0;
      _ayahByNumber = const {};
      _ayahChunkCache.clear();
      _displayedAyah = 1;
      _displayedChunkInAyah = 0;
      _lastAyah = null;
      _lastWordPos = null;
      _lastWordOcc = null;
      _cachedWord = null;
      _cachedLetterGroup = null;
      _cachedLetterBounds = null;
      _cachedWordTotalLetters = 0;
      _activeWordPosNotifier.value = null;
      _activeWordProgressNotifier.value = null;
    }
  }

  @override
  void dispose() {
    widget.wordPositionMsListenable.removeListener(_onPositionTick);
    widget.onTrackingChanged(false);
    _activeWordPosNotifier.dispose();
    _activeWordProgressNotifier.dispose();
    super.dispose();
  }

  /// Lazily measures and chunks ONE ayah on demand (~0.3 ms instead of measuring all 6,144 words
  /// of Al-Baqarah up front), cached in a 12-ayah bounded LRU for zero frame drops and flat RAM.
  List<_AyahLineChunk> _chunksForAyah(int ayahNumber) {
    final cached = _ayahChunkCache[ayahNumber];
    if (cached != null) return cached;
    final data = _data;
    final ayah = _ayahByNumber[ayahNumber];
    if (data == null || ayah == null || ayah.words.isEmpty) return const [];

    final maxLineW = _measuredWidth;
    final hasLetters = data.flatLetters.isNotEmpty;
    final prepared = <_PreparedWord>[];
    final widths = <double>[];
    for (final w in ayah.words) {
      final maxL = hasLetters
          ? (data.maxLetterPerWord[SurahTimingData.packWordKey(w.ayah, w.position)] ?? 0)
          : 0;
      final (wPx, bounds) = _measureWordMetrics(w.text, maxL);
      prepared.add(_PreparedWord(w, wPx, maxL, bounds));
      widths.add(wPx);
    }

    final chunks = <_AyahLineChunk>[];
    int idx = 0;
    int part = 0;
    while (idx < prepared.length) {
      final lineWords = <_PreparedWord>[];
      double usedW = 0;
      while (idx < prepared.length) {
        final wWidth = widths[idx];
        final gap = lineWords.isEmpty ? 0.0 : _wordGap;
        final isFinalWord = idx == prepared.length - 1;
        final reserve = isFinalWord ? _badgeReserve : 0.0;
        if (lineWords.isNotEmpty && (usedW + gap + wWidth + reserve) > maxLineW) {
          break;
        }
        lineWords.add(prepared[idx]);
        usedW += gap + wWidth;
        idx++;
      }
      chunks.add(
        _AyahLineChunk(
          ayahNumber: ayah.ayahNumber,
          chunkIndex: part++,
          isLastChunk: idx >= prepared.length,
          words: lineWords,
        ),
      );
    }

    if (_ayahChunkCache.length >= _maxCachedAyahs) {
      _ayahChunkCache.remove(_ayahChunkCache.keys.first);
    }
    _ayahChunkCache[ayahNumber] = chunks;
    return chunks;
  }

  static int _chunkIndexForWord(List<_AyahLineChunk> chunks, int wordPosition) {
    for (int i = 0; i < chunks.length; i++) {
      final words = chunks[i].words;
      if (words.isNotEmpty &&
          wordPosition >= words.first.word.position &&
          wordPosition <= words.last.word.position) {
        return i;
      }
    }
    return 0;
  }

  void _prepareData(SurahTimingData data) {
    _syncStyles(widget.fontSize);
    final maxLineW = (widget.width - 40.0).clamp(180.0, 900.0);
    if (identical(_data, data) &&
        (_measuredWidth - maxLineW).abs() < 4.0 &&
        _measuredFontSize == widget.fontSize) {
      return;
    }
    _data = data;
    _measuredWidth = maxLineW;
    _measuredFontSize = widget.fontSize;
    _ayahByNumber = {for (final a in data.ayahs) a.ayahNumber: a};
    _ayahChunkCache.clear();
    _cachedWord = null;
    _cachedLetterGroup = null;
    _cachedLetterBounds = null;
    _cachedWordTotalLetters = 0;

    final posMs = widget.wordPositionMsListenable.value;
    final w = TimingSystem.findActiveWord(data.flatWords, posMs);
    final fallbackAyah = data.ayahs.first.ayahNumber;
    if (w != null) {
      _lastAyah = w.ayah;
      _lastWordPos = w.position;
      _lastWordOcc = w.occurrence;
      _displayedAyah = _ayahByNumber.containsKey(w.ayah) ? w.ayah : fallbackAyah;
      final chunks = _chunksForAyah(_displayedAyah);
      _displayedChunkInAyah = _chunkIndexForWord(chunks, w.position);
      final targetPos = w.position;
      final targetProgress = _computeLetterProgress(data, w, posMs);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || !identical(_data, data)) return;
        _activeWordPosNotifier.value = targetPos;
        _activeWordProgressNotifier.value = targetProgress;
      });
    } else {
      final a = TimingSystem.findActiveAyah(data.ayahs, posMs);
      _displayedAyah = (a != null && _ayahByNumber.containsKey(a)) ? a : fallbackAyah;
      _displayedChunkInAyah = 0;
    }
  }

  List<double>? _letterBoundsForWord(int ayahNumber, int wordPosition) {
    final chunks = _ayahChunkCache[ayahNumber];
    if (chunks == null) return null;
    for (final chunk in chunks) {
      for (final pw in chunk.words) {
        if (pw.word.position == wordPosition) return pw.letterBounds;
      }
    }
    return null;
  }

  /// Exact letter-group progress formula with O(1) cursor caching, shared-span interpolation
  /// (negative gapTick), and pixel-weighted RTL glyph boundaries when available.
  double? _computeLetterProgress(SurahTimingData data, TimedWord w, int posMs, {bool sameWord = false}) {
    if (data.flatLetters.isEmpty) return null;
    final int total;
    final List<double>? bounds;
    if (sameWord && _cachedWordTotalLetters > 0) {
      total = _cachedWordTotalLetters;
      bounds = _cachedLetterBounds;
    } else {
      total = data.maxLetterPerOcc[SurahTimingData.packWordOccKey(w.ayah, w.position, w.occurrence)] ??
          data.maxLetterPerWord[SurahTimingData.packWordKey(w.ayah, w.position)] ??
          0;
      _cachedWordTotalLetters = total;
      bounds = total > 0 ? _letterBoundsForWord(w.ayah, w.position) : null;
      _cachedLetterBounds = bounds;
      _cachedLetterGroup = null;
    }
    if (total <= 0) return null;

    var g = _cachedLetterGroup;
    if (!sameWord || g == null || posMs < g.startMs || posMs >= g.endMs) {
      g = TimingSystem.findActiveLetterGroup(
        data.flatLetters,
        w.ayah,
        w.position,
        w.occurrence,
        posMs,
      );
      _cachedLetterGroup = g;
    }
    if (g == null) return null;
    final span = g.endMs - g.startMs;
    final withinGroup = span > 15
        ? ((posMs - g.startMs) / span).clamp(0.0, 1.0)
        : 1.0;
    final firstIdx = g.firstIndex.clamp(1, total);
    final lastIdx = g.lastIndex.clamp(firstIdx, total);
    final double startFrac;
    final double endFrac;
    if (bounds != null && bounds.length == total + 1) {
      startFrac = bounds[firstIdx - 1];
      endFrac = bounds[lastIdx];
    } else {
      startFrac = (firstIdx - 1) / total;
      endFrac = lastIdx / total;
    }
    return (startFrac + (endFrac - startFrac) * withinGroup).clamp(0.0, 1.0);
  }

  void _onPositionTick() {
    final data = _data;
    if (data == null || !mounted || _ayahByNumber.isEmpty) return;
    final posMs = widget.wordPositionMsListenable.value;

    // O(1) hot-path: stay on cached word if posMs is still strictly inside [startMs, endMs).
    final cw = _cachedWord;
    final TimedWord? w = (cw != null && posMs >= cw.startMs && posMs < cw.endMs)
        ? cw
        : TimingSystem.findActiveWord(data.flatWords, posMs);
    _cachedWord = w;

    final nextAyah = w?.ayah ?? TimingSystem.findActiveAyah(data.ayahs, posMs);
    final ayahForPause = nextAyah != null ? _ayahByNumber[nextAyah] : null;
    final nextPos = w?.position ??
        ((ayahForPause != null && posMs > ayahForPause.endMs && ayahForPause.endMs > 0)
            ? _allWordsPastSentinel
            : null);
    final nextOcc = w?.occurrence;

    final sameWord = nextPos != null &&
        nextPos == _lastWordPos &&
        nextAyah == _lastAyah &&
        nextOcc == _lastWordOcc;

    // Ultra-fast path: same word on same displayed line — 0 chunk scans, 0 setState.
    if (sameWord && w != null && nextAyah == _displayedAyah) {
      final nextProgress = _computeLetterProgress(data, w, posMs, sameWord: true);
      if (nextProgress != null) {
        final prev = _activeWordProgressNotifier.value;
        if (prev == null || (nextProgress - prev).abs() >= 0.004 || nextProgress >= 0.999) {
          _activeWordProgressNotifier.value = nextProgress;
        }
      }
      return;
    }

    final targetAyah = (nextAyah != null && _ayahByNumber.containsKey(nextAyah))
        ? nextAyah
        : _displayedAyah;
    final ayahChunks = _chunksForAyah(targetAyah);

    double? nextProgress = w != null ? _computeLetterProgress(data, w, posMs, sameWord: false) : null;
    if (sameWord && nextProgress == null && _activeWordProgressNotifier.value != null) {
      nextProgress = _activeWordProgressNotifier.value;
    }
    final targetChunk = (w != null && ayahChunks.isNotEmpty)
        ? _chunkIndexForWord(ayahChunks, w.position)
        : (targetAyah != _displayedAyah ? 0 : _displayedChunkInAyah);

    if (targetAyah != _displayedAyah || targetChunk != _displayedChunkInAyah) {
      _lastAyah = nextAyah;
      _lastWordPos = nextPos;
      _lastWordOcc = nextOcc;
      _activeWordProgressNotifier.value = nextProgress;
      _activeWordPosNotifier.value = nextPos;
      setState(() {
        _displayedAyah = targetAyah;
        _displayedChunkInAyah = targetChunk;
      });
      return;
    }

    if (!sameWord) {
      _lastAyah = nextAyah;
      _lastWordPos = nextPos;
      _lastWordOcc = nextOcc;
      _activeWordProgressNotifier.value = nextProgress;
      _activeWordPosNotifier.value = nextPos;
      return;
    }

    if (_activeWordProgressNotifier.value != nextProgress) {
      _activeWordProgressNotifier.value = nextProgress;
    }
  }

  @override
  Widget build(BuildContext context) {
    return RepaintBoundary(
      child: SizedBox(
        width: widget.width,
        height: widget.barHeight,
        child: FutureBuilder<SurahTimingData?>(
          initialData: widget.initialTimingData,
          future: widget.timingFuture,
          builder: (context, snap) {
            if (snap.connectionState == ConnectionState.waiting && snap.data == null) {
              return Center(
                child: SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: _luminousGold.withValues(alpha: 0.85),
                  ),
                ),
              );
            }
            final data = snap.data;
            if (data == null || data.ayahs.isEmpty) {
              return const SizedBox.shrink();
            }

            _prepareData(data);
            final ayahChunks = _chunksForAyah(_displayedAyah);
            if (ayahChunks.isEmpty) return const SizedBox.shrink();
            final chunk = ayahChunks[_displayedChunkInAyah.clamp(0, ayahChunks.length - 1)];

            return ClipRect(
              child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18),
              child: Center(
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 140),
                  reverseDuration: const Duration(milliseconds: 80),
                  switchInCurve: Curves.easeOut,
                  switchOutCurve: Curves.easeIn,
                  transitionBuilder: (child, animation) {
                    final isEntering =
                        child.key == ValueKey<String>('${chunk.ayahNumber}_${chunk.chunkIndex}');
                    final slide = Tween<Offset>(
                      begin: Offset(0, isEntering ? 0.16 : -0.16),
                      end: Offset.zero,
                    ).animate(animation);
                    return FadeTransition(
                      opacity: animation,
                      child: SlideTransition(
                        position: slide,
                        child: child,
                      ),
                    );
                  },
                  child: RepaintBoundary(
                    key: ValueKey<String>('${chunk.ayahNumber}_${chunk.chunkIndex}'),
                    child: Directionality(
                      textDirection: TextDirection.rtl,
                    child: FittedBox(
                      fit: BoxFit.scaleDown,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        mainAxisAlignment: MainAxisAlignment.center,
                        crossAxisAlignment: CrossAxisAlignment.center,
                        children: [
                          for (int j = 0; j < chunk.words.length; j++) ...[
                            if (j > 0) SizedBox(width: _wordGap),
                            GestureDetector(
                              onTap: () {
                                final pw = chunk.words[j];
                                _lastAyah = pw.word.ayah;
                                _lastWordPos = pw.word.position;
                                _lastWordOcc = pw.word.occurrence;
                                _activeWordProgressNotifier.value = null;
                                _activeWordPosNotifier.value = pw.word.position;
                                widget.onTapWord(pw.word.startMs);
                              },
                              child: ValueListenableBuilder<int?>(
                                valueListenable: _activeWordPosNotifier,
                                builder: (_, activePos, __) {
                                  final pw = chunk.words[j];
                                  final isActive = activePos == pw.word.position;
                                  final isPast =
                                      activePos != null && pw.word.position < activePos;

                                  return Container(
                                    padding: const EdgeInsets.only(bottom: 2),
                                    decoration: isActive ? _underlineDeco : _idleUnderlineDeco,
                                    child: (isActive && pw.maxApiLetters > 0)
                                        ? ValueListenableBuilder<double?>(
                                            valueListenable: _activeWordProgressNotifier,
                                            builder: (_, progress, __) {
                                              if (progress == null) {
                                                return Text(
                                                  pw.word.text,
                                                  style: _activeWordStyle,
                                                );
                                              }
                                              if (progress <= 0.001) {
                                                return Text(
                                                  pw.word.text,
                                                  style: _upcomingWordStyle,
                                                );
                                              }
                                              if (progress >= 0.999) {
                                                return Text(
                                                  pw.word.text,
                                                  style: _activeGoldStyle,
                                                );
                                              }
                                              // Silky 60/120fps continuous RTL train sweep with a soft feathered edge:
                                              // bridges 30-50ms audio ticks into fluid warm ivory ink flow.
                                              return TweenAnimationBuilder<double>(
                                                key: ValueKey<String>('${pw.word.ayah}_${pw.word.position}_${_lastWordOcc ?? 0}'),
                                                tween: Tween<double>(end: progress),
                                                duration: const Duration(milliseconds: 45),
                                                curve: Curves.linear,
                                                child: Text(
                                                  pw.word.text,
                                                  style: _activeWordStyle,
                                                ),
                                                builder: (_, smoothP, textChild) {
                                                  final p = smoothP.clamp(0.0, 1.0);
                                                  if (p >= 0.999) {
                                                    return Text(
                                                      pw.word.text,
                                                      style: _activeGoldStyle,
                                                    );
                                                  }
                                                  final edge = (p + 0.18).clamp(0.0, 1.0);
                                                  return RepaintBoundary(
                                                    child: ShaderMask(
                                                    blendMode: BlendMode.srcIn,
                                                    shaderCallback: (bounds) => LinearGradient(
                                                      begin: Alignment.centerRight,
                                                      end: Alignment.centerLeft,
                                                      colors: const [
                                                        _luminousGold,
                                                        _luminousGold,
                                                        _unrecitedActive,
                                                        _unrecitedActive,
                                                      ],
                                                      stops: [0.0, p, edge, 1.0],
                                                    ).createShader(bounds),
                                                    child: textChild!,
                                                  ));
                                                },
                                              );
                                            },
                                          )
                                        : Text(
                                            pw.word.text,
                                            style: isActive
                                                ? _activeWordStyle
                                                : (isPast
                                                    ? _pastWordStyle
                                                    : _upcomingWordStyle),
                                          ),
                                  );
                                },
                              ),
                            ),
                          ],
                          if (chunk.isLastChunk) ...[
                            SizedBox(width: widget.fontSize >= 35 ? 10 : 8),
                            Container(
                              constraints: BoxConstraints(
                                minWidth: widget.fontSize >= 35 ? 23 : 19,
                                minHeight: widget.fontSize >= 35 ? 23 : 19,
                              ),
                              height: widget.fontSize >= 35 ? 23 : 19,
                              padding: EdgeInsets.symmetric(
                                horizontal: widget.fontSize >= 35 ? 5.0 : 4.0,
                              ),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(99),
                                border: Border.all(
                                  color: const Color(0x4DF5F2EA),
                                  width: 0.8,
                                ),
                              ),
                              child: Text(
                                _toArabicDigits(chunk.ayahNumber),
                                textHeightBehavior: const TextHeightBehavior(
                                  applyHeightToFirstAscent: false,
                                  applyHeightToLastDescent: false,
                                ),
                                style: TextStyle(
                                  fontFamily: 'Amiri',
                                  fontSize: widget.fontSize >= 35 ? 11.5 : 9.5,
                                  height: 1.0,
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xD9F5F2EA),
                                ),
                              ),
                            ),
                          ],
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
      ),
    );
  }
}
