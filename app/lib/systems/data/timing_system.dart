import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../../core/models.dart';
import '../platform/diagnostics.dart';

Map<String, dynamic>? _decodeJsonMap(String raw) {
  final decoded = jsonDecode(raw);
  return decoded is Map<String, dynamic> ? decoded : null;
}

class _UnifiedTimingParsePayload {
  final int surahNumber;
  final Map<String, dynamic> timingJson;
  final Map<int, Map<int, String>> textMap;
  const _UnifiedTimingParsePayload(this.surahNumber, this.timingJson, this.textMap);
}

SurahTimingData? _parseMinimalTimingPayload(_UnifiedTimingParsePayload p) {
  final rawSurahs = p.timingJson['surahs'];
  if (rawSurahs is! List || rawSurahs.isEmpty) return null;

  Map<String, dynamic>? block;
  for (final item in rawSurahs) {
    if (item is Map<String, dynamic> && (item['s'] as num?)?.toInt() == p.surahNumber) {
      block = item;
      break;
    }
  }
  block ??= rawSurahs.first is Map<String, dynamic> ? rawSurahs.first as Map<String, dynamic> : null;
  final rawAyahs = block?['a'];
  if (rawAyahs is! List || rawAyahs.isEmpty) return null;

  final textMap = p.textMap;
  final flat = <TimedWord>[];
  final flatLetters = <TimedLetter>[];
  final ayahBounds = <int, (int, int)>{};
  final wordOccCounts = <int, int>{};

  for (final rawAyah in rawAyahs) {
    if (rawAyah is! List || rawAyah.length < 3 || rawAyah[0] is! num || rawAyah[1] is! num || rawAyah[2] is! List) {
      continue;
    }
    final ayah = (rawAyah[0] as num).toInt();
    final ayahStartTick = (rawAyah[1] as num).toInt();
    final rawWords = rawAyah[2] as List;

    // Ayah 15:7 has 8 words in JSON (لَّوْ + مَا) vs 7 words in QPC (لَّوۡمَا).
    final remapQpc15_7 = p.surahNumber == 15 &&
        ayah == 7 &&
        (textMap[7]?.length ?? 0) == 7 &&
        rawWords.any((w) => w is List && w.isNotEmpty && w[0] is num && (w[0] as num).toInt() == 8);

    for (final wt in rawWords) {
      if (wt is! List || wt.length < 3 || wt[0] is! num || wt[1] is! num || wt[2] is! num) continue;
      final rawPos = (wt[0] as num).toInt();
      int pos = rawPos;
      int letterShift = 0;
      bool mergeIntoPrevWord1 = false;
      if (remapQpc15_7) {
        if (rawPos == 2) {
          pos = 1;
          letterShift = 2;
          mergeIntoPrevWord1 = flat.isNotEmpty && flat.last.ayah == 7 && flat.last.position == 1;
        } else if (rawPos >= 3) {
          pos = rawPos - 1;
        }
      }
      final wordText = textMap[ayah]?[pos];
      if (wordText == null || wordText.isEmpty) continue;

      final wordStartTick = ayahStartTick + (wt[1] as num).toInt();
      final durTick = (wt[2] as num).toInt();
      final wordEndTick = wordStartTick + (durTick > 0 ? durTick : 1);
      final startMs = wordStartTick * 10;
      final endMs = wordEndTick * 10;

      final int occ;
      if (mergeIntoPrevWord1) {
        final prevW = flat.last;
        occ = prevW.occurrence;
        flat[flat.length - 1] = TimedWord(
          ayah: prevW.ayah,
          position: prevW.position,
          text: prevW.text,
          startMs: startMs < prevW.startMs ? startMs : prevW.startMs,
          endMs: endMs > prevW.endMs ? endMs : prevW.endMs,
          occurrence: occ,
        );
      } else {
        final wKey = SurahTimingData.packWordKey(ayah, pos);
        occ = (wordOccCounts[wKey] ?? 0) + 1;
        wordOccCounts[wKey] = occ;
        flat.add(
          TimedWord(
            ayah: ayah,
            position: pos,
            text: wordText,
            startMs: startMs,
            endMs: endMs,
            occurrence: occ,
          ),
        );
      }
      final prev = ayahBounds[ayah];
      if (prev == null) {
        ayahBounds[ayah] = (startMs, endMs);
      } else {
        ayahBounds[ayah] = (
          startMs < prev.$1 ? startMs : prev.$1,
          endMs > prev.$2 ? endMs : prev.$2,
        );
      }

      if (wt.length >= 4 && wt[3] is List) {
        final flatL = wt[3] as List;
        int prevLetterIdx = 0;
        int prevEndTick = 0;
        for (int i = 0; i + 2 < flatL.length; i += 3) {
          if (flatL[i] is! num || flatL[i + 1] is! num || flatL[i + 2] is! num) continue;
          final delta = (flatL[i] as num).toInt();
          final gapTick = (flatL[i + 1] as num).toInt();
          final lDurRaw = (flatL[i + 2] as num).toInt();
          final lDur = lDurRaw > 0 ? lDurRaw : 1;
          final letterIdx0 = i == 0 ? delta : (prevLetterIdx + delta);
          if (letterIdx0 < 0) continue;
          final lStartTick = i == 0 ? (wordStartTick + gapTick) : (prevEndTick + gapTick);
          final lEndTick = lStartTick + lDur;
          prevLetterIdx = letterIdx0;
          prevEndTick = lEndTick;
          flatLetters.add(
            TimedLetter(
              ayah: ayah,
              wordPosition: pos,
              letterIndex: letterIdx0 + letterShift + 1,
              startMs: lStartTick * 10,
              endMs: lEndTick * 10,
              occurrence: occ,
            ),
          );
        }
      }
    }
  }

  if (flat.isEmpty) return null;
  if (flatLetters.isNotEmpty) {
    flatLetters.sort((a, b) {
      final c = a.startMs.compareTo(b.startMs);
      if (c != 0) return c;
      final e = a.endMs.compareTo(b.endMs);
      return e != 0 ? e : a.letterIndex.compareTo(b.letterIndex);
    });
  }
  return TimingSystem.buildCanonicalSurahDataPublic(
    p.surahNumber,
    textMap,
    flat,
    ayahBounds,
    flatLetters: flatLetters,
  );
}

SurahTimingData? _parseUnifiedTimingPayload(_UnifiedTimingParsePayload p) {
  final textMap = p.textMap;
  if (textMap.isEmpty) return null;
  if (p.timingJson['surahs'] is List) {
    return _parseMinimalTimingPayload(p);
  }

  final flatLetters = <TimedLetter>[];
  final rawLetters = p.timingJson['letters'];
  if (rawLetters is List) {
    for (final item in rawLetters) {
      if (item is List &&
          item.length >= 5 &&
          item[0] is num &&
          item[1] is num &&
          item[2] is num &&
          item[3] is num &&
          item[4] is num) {
        final occ = (item.length >= 6 && item[5] is num) ? (item[5] as num).toInt() : 1;
        flatLetters.add(
          TimedLetter(
            ayah: (item[0] as num).toInt(),
            wordPosition: (item[1] as num).toInt(),
            letterIndex: (item[2] as num).toInt(),
            startMs: (item[3] as num).toInt(),
            endMs: (item[4] as num).toInt(),
            occurrence: occ,
          ),
        );
      }
    }
    flatLetters.sort((a, b) {
      final c = a.startMs.compareTo(b.startMs);
      if (c != 0) return c;
      final e = a.endMs.compareTo(b.endMs);
      return e != 0 ? e : a.letterIndex.compareTo(b.letterIndex);
    });
  }

  final flat = <TimedWord>[];
  final ayahBounds = <int, (int, int)>{};
  final rawWords = p.timingJson['words'];
  if (rawWords is List) {
    for (final item in rawWords) {
      if (item is List &&
          item.length >= 4 &&
          item[0] is num &&
          item[1] is num &&
          item[2] is num &&
          item[3] is num) {
        final ayah = (item[0] as num).toInt();
        final pos = (item[1] as num).toInt();
        final startMs = (item[2] as num).toInt();
        final endMs = (item[3] as num).toInt();
        final wordText = textMap[ayah]?[pos];
        if (wordText == null || wordText.isEmpty) continue;
        final occ = (item.length >= 5 && item[4] is num) ? (item[4] as num).toInt() : 1;
        flat.add(
          TimedWord(
            ayah: ayah,
            position: pos,
            text: wordText,
            startMs: startMs,
            endMs: endMs,
            occurrence: occ,
          ),
        );
        final prev = ayahBounds[ayah];
        if (prev == null) {
          ayahBounds[ayah] = (startMs, endMs);
        } else {
          ayahBounds[ayah] = (
            startMs < prev.$1 ? startMs : prev.$1,
            endMs > prev.$2 ? endMs : prev.$2,
          );
        }
      }
    }
  }
  if (flat.isEmpty) return null;
  return TimingSystem.buildCanonicalSurahDataPublic(
    p.surahNumber,
    textMap,
    flat,
    ayahBounds,
    flatLetters: flatLetters,
  );
}

typedef TimingDiskReader = Future<String?> Function(String cacheKey);
typedef TimingDiskWriter = Future<void> Function(String cacheKey, String rawJson);
typedef TimingDiskPrefixDeleter = Future<void> Function(String keyPrefix);

class _HostCircuitState {
  int consecutiveFailures = 0;
  DateTime? openUntil;
}

/// Isolated Word-by-Word & Letter-by-Letter Timing System.
/// Uses the Listen2Quran static v1 API exclusively (zero third-party fallbacks):
/// - Unified timing JSON: `https://listen2quraan.pages.dev/timing/{slug}/{001}`
/// - Canonical Uthmani text JSON: `https://listen2quraan.pages.dev/api/v1/text/{surah}.json`
class TimingSystem {
  static const String _timingBaseUrl = 'https://listen2quraan.pages.dev/timing';
  static const String _textBaseUrl = 'https://listen2quraan.pages.dev/api/v1/text';

  final http.Client _client;
  final TimingDiskReader? _readDisk;
  final TimingDiskWriter? _writeDisk;
  final TimingDiskPrefixDeleter? _deletePrefix;
  final LogSystem? _log;

  final Map<String, SurahTimingData> _memCache = {};
  final Map<String, Future<SurahTimingData?>> _inFlight = {};
  final Map<String, _HostCircuitState> _hostBreakers = {};
  final Set<String> _permanent404Keys = {};

  TimingSystem({
    http.Client? client,
    TimingDiskReader? readDisk,
    TimingDiskWriter? writeDisk,
    TimingDiskPrefixDeleter? deletePrefix,
    LogSystem? log,
  })  : _client = client ?? http.Client(),
        _readDisk = readDisk,
        _writeDisk = writeDisk,
        _deletePrefix = deletePrefix,
        _log = log;

  static String _cleanSlug(String slug) =>
      slug.trim().replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  static String _cacheKey(String reciterSlug, int surahNumber) =>
      'timing_v3_${_cleanSlug(reciterSlug)}_$surahNumber';

  /// Maps Arabic Extended-A open tanween (U+08F0..U+08F2) to standard tanween (U+064B..U+064D)
  /// present in KFGQPC UthmanicHafs1Ver18.ttf so Flutter never falls back to system fonts.
  static String _normalizeForUthmanicFont(String input) {
    if (input.isEmpty) return input;
    return input
        .replaceAll('ࣰ', 'ً')
        .replaceAll('ࣱ', 'ٌ')
        .replaceAll('ࣲ', 'ٍ');
  }

  /// Synchronous RAM cache lookup so FutureBuilder paints cached timing on Frame 1.
  SurahTimingData? getCachedTimingSync({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    if (reciterSlug.trim().isEmpty ||
        timingBaseUrl.trim().isEmpty ||
        surahNumber < 1 ||
        surahNumber > 114) {
      return null;
    }
    return _memCache[_cacheKey(reciterSlug, surahNumber)];
  }

  Future<SurahTimingData?> fetchSurahTiming({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    final slug = reciterSlug.trim();
    if (slug.isEmpty ||
        timingBaseUrl.trim().isEmpty ||
        surahNumber < 1 ||
        surahNumber > 114) {
      return Future<SurahTimingData?>.value(null);
    }
    final key = _cacheKey(slug, surahNumber);

    final mem = _memCache[key];
    if (mem != null) return Future<SurahTimingData?>.value(mem);

    final existing = _inFlight[key];
    if (existing != null) return existing;

    final future = _loadUnifiedTiming(
      reciterSlug: slug,
      surahNumber: surahNumber,
      key: key,
    );
    _inFlight[key] = future;
    future.whenComplete(() => _inFlight.remove(key));
    return future;
  }

  /// Prefetches and persists timing JSON to disk for offline playback (called by DownloadSystem).
  Future<void> prefetchForTrack(PlaybackTrack track) async {
    if (track.timingBaseUrl.trim().isEmpty) return;
    await fetchSurahTiming(
      reciterSlug: track.reciterSlug,
      timingBaseUrl: track.timingBaseUrl,
      surahNumber: track.surahNumber,
    );
  }

  /// Returns true only when the server explicitly answered HTTP 404 for this track's timing.
  bool isPermanentlyUnavailable({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    if (reciterSlug.trim().isEmpty || timingBaseUrl.trim().isEmpty) return true;
    return _permanent404Keys.contains(_cacheKey(reciterSlug, surahNumber));
  }

  void clearMemoryCache() {
    _memCache.clear();
    _permanent404Keys.clear();
    _hostBreakers.clear();
  }

  void resetCircuitBreakers() {
    _hostBreakers.clear();
  }

  bool _isHostCircuitOpen(String host) {
    final state = _hostBreakers[host];
    if (state == null || state.openUntil == null) return false;
    if (DateTime.now().isBefore(state.openUntil!)) return true;
    state.openUntil = null;
    return false;
  }

  void _recordHostSuccess(String host) {
    _hostBreakers.remove(host);
  }

  void _recordHostFailure(String host) {
    final state = _hostBreakers.putIfAbsent(host, _HostCircuitState.new);
    state.consecutiveFailures++;
    final cooldownSec = state.consecutiveFailures == 1
        ? 20
        : (state.consecutiveFailures == 2 ? 40 : 60);
    state.openUntil = DateTime.now().add(Duration(seconds: cooldownSec));
  }

  /// Removes cached reciter-specific timing files when a reciter's offline downloads are deleted.
  Future<void> deleteReciterTimings(String reciterSlug) async {
    final prefix = 'timing_v3_${_cleanSlug(reciterSlug)}_';
    _memCache.removeWhere((k, _) => k.startsWith(prefix));
    _permanent404Keys.removeWhere((k) => k.startsWith(prefix));
    await _deletePrefix?.call(prefix);
  }

  Future<SurahTimingData?> _loadUnifiedTiming({
    required String reciterSlug,
    required int surahNumber,
    required String key,
  }) async {
    try {
      final pad = surahNumber.toString().padLeft(3, '0');
      final timingUri = Uri.parse('$_timingBaseUrl/$reciterSlug/$pad');
      final results = await Future.wait<dynamic>([
        _getCachedJson(key, timingUri, trackPermanent404: true),
        _fetchSurahTextMap(surahNumber),
      ]);
      final timingJson = results[0] as Map<String, dynamic>?;
      final textMap = results[1] as Map<int, Map<int, String>>;
      if (timingJson == null || textMap.isEmpty) return null;

      final payload = _UnifiedTimingParsePayload(surahNumber, timingJson, textMap);
      final rawLetters = timingJson['letters'];
      final isLarge = (rawLetters is List && rawLetters.length > 1500) ||
          timingJson['surahs'] is List && textMap.length > 20 ||
          textMap.length > 40;
      final parsed = isLarge
          ? await compute(_parseUnifiedTimingPayload, payload)
          : _parseUnifiedTimingPayload(payload);

      if (parsed != null && parsed.ayahs.isNotEmpty) {
        if (_memCache.length >= 4 && !_memCache.containsKey(key)) {
          _memCache.remove(_memCache.keys.first);
        }
        _memCache[key] = parsed;
        return parsed;
      }
      return null;
    } catch (e) {
      _log?.warn('TIMING', 'Failed to load unified timing ($reciterSlug #$surahNumber): $e');
      return null;
    }
  }

  Future<Map<String, dynamic>?> _decodeOffMainIfLarge(String raw) {
    if (raw.length > 32768) {
      return compute(_decodeJsonMap, raw);
    }
    return Future<Map<String, dynamic>?>.value(_decodeJsonMap(raw));
  }

  Future<Map<String, dynamic>?> _getCachedJson(
    String cacheKey,
    Uri uri, {
    bool trackPermanent404 = false,
    Duration timeout = const Duration(seconds: 8),
  }) async {
    final cached = await _readDisk?.call(cacheKey);
    if (cached != null && cached.isNotEmpty) {
      try {
        final decoded = await _decodeOffMainIfLarge(cached);
        if (decoded != null) return decoded;
      } catch (_) {}
    }

    final host = uri.host;
    if (_isHostCircuitOpen(host)) {
      return null;
    }

    final maxAttempts = (_hostBreakers[host]?.consecutiveFailures ?? 0) > 0 ? 1 : 3;
    for (int attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        final res = await _client.get(uri).timeout(timeout);
        if (res.statusCode == 404) {
          _recordHostSuccess(host);
          if (trackPermanent404) {
            if (_permanent404Keys.length >= 64) {
              _permanent404Keys.remove(_permanent404Keys.first);
            }
            _permanent404Keys.add(cacheKey);
          }
          return null;
        }
        if (res.statusCode != 200) {
          throw Exception('HTTP ${res.statusCode}');
        }
        final ct = (res.headers['content-type'] ?? '').toLowerCase();
        if (ct.contains('text/html')) {
          throw Exception('Unexpected HTML response');
        }
        final raw = utf8.decode(res.bodyBytes);
        final decoded = await _decodeOffMainIfLarge(raw);
        if (decoded == null) return null;
        _recordHostSuccess(host);
        _permanent404Keys.remove(cacheKey);
        if (_writeDisk != null) unawaited(_writeDisk.call(cacheKey, raw).catchError((_) {}));
        return decoded;
      } catch (e) {
        if (attempt == maxAttempts - 1) {
          _recordHostFailure(host);
          _log?.warn('TIMING', 'Host $host degraded ($uri): $e');
          return null;
        }
        await Future<void>.delayed(Duration(milliseconds: 400 * (1 << attempt)));
      }
    }
    return null;
  }

  /// Parses static text `ayahs` array (`[[ayahNum, [[pos, uthmani, plain, id], ...]], ...]`)
  /// into canonical `{ayahNum: {pos: normalizedUthmaniWord}}`.
  static Map<int, Map<int, String>> parseMp3QuranAyahsPublic(dynamic rawAyahs) =>
      _parseUthmaniAyahs(rawAyahs);

  static Map<int, Map<int, String>> _parseUthmaniAyahs(dynamic rawAyahs) {
    final textMap = <int, Map<int, String>>{};
    if (rawAyahs is! List) return textMap;
    for (final rawAyah in rawAyahs) {
      if (rawAyah is List && rawAyah.length >= 2 && rawAyah[1] is List) {
        final ayahNum = (rawAyah[0] as num?)?.toInt() ?? 0;
        if (ayahNum <= 0) continue;
        final wordsForAyah = <int, String>{};
        for (final rawWord in rawAyah[1] as List) {
          if (rawWord is List && rawWord.length >= 2 && rawWord[0] != null && rawWord[1] != null) {
            final pos = (rawWord[0] as num).toInt();
            final txt = _normalizeForUthmanicFont(rawWord[1].toString());
            if (pos > 0 && txt.isNotEmpty) wordsForAyah[pos] = txt;
          }
        }
        if (wordsForAyah.isNotEmpty) textMap[ayahNum] = wordsForAyah;
      }
    }
    return textMap;
  }

  /// Fetches canonical Uthmani text from `/api/v1/text/{surah}.json` once per surah
  /// and persists it on disk so it works 100% offline across every reciter.
  Future<Map<int, Map<int, String>>> _fetchSurahTextMap(int surahNumber) async {
    final cacheKey = 'text_v1_surah_$surahNumber';
    final textJson = await _getCachedJson(
      cacheKey,
      Uri.parse('$_textBaseUrl/$surahNumber.json'),
      timeout: const Duration(seconds: 6),
    );
    final data = textJson?['data'];
    if (data is Map<String, dynamic>) {
      return _parseUthmaniAyahs(data['ayahs']);
    }
    return const {};
  }

  static SurahTimingData buildCanonicalSurahDataPublic(
    int surahNumber,
    Map<int, Map<int, String>> textMap,
    List<TimedWord> flat,
    Map<int, (int, int)> ayahBounds, {
    List<TimedLetter> flatLetters = const [],
  }) =>
      _buildCanonicalSurahDataStatic(
        surahNumber,
        textMap,
        flat,
        ayahBounds,
        flatLetters: flatLetters,
      );

  static SurahTimingData _buildCanonicalSurahDataStatic(
    int surahNumber,
    Map<int, Map<int, String>> textMap,
    List<TimedWord> flat,
    Map<int, (int, int)> ayahBounds, {
    List<TimedLetter> flatLetters = const [],
  }) {
    flat.sort((a, b) {
      final c = a.startMs.compareTo(b.startMs);
      return c != 0 ? c : a.endMs.compareTo(b.endMs);
    });

    final firstTiming = <int, Map<int, TimedWord>>{};
    for (final tw in flat) {
      final byPos = firstTiming.putIfAbsent(tw.ayah, () => <int, TimedWord>{});
      byPos.putIfAbsent(tw.position, () => tw);
    }

    final ayahNumbers = textMap.keys.toList()..sort();
    final ayahs = <TimedAyah>[];
    int prevAyahEnd = 0;
    for (final ayahNum in ayahNumbers) {
      final rawWords = textMap[ayahNum]!;
      final positions = rawWords.keys.toList()..sort();
      final bounds = ayahBounds[ayahNum];
      final ayahStart = bounds?.$1 ?? prevAyahEnd;
      final ayahEnd = bounds?.$2 ?? ayahStart;
      if (ayahEnd > prevAyahEnd) prevAyahEnd = ayahEnd;

      final canonicalWords = <TimedWord>[];
      int lastKnownStart = ayahStart;
      for (final pos in positions) {
        final timed = firstTiming[ayahNum]?[pos];
        final startMs = timed?.startMs ?? lastKnownStart;
        final endMs = timed?.endMs ?? startMs;
        if (timed != null) lastKnownStart = timed.startMs;
        canonicalWords.add(
          TimedWord(
            ayah: ayahNum,
            position: pos,
            text: rawWords[pos]!,
            startMs: startMs,
            endMs: endMs,
          ),
        );
      }

      ayahs.add(
        TimedAyah(
          ayahNumber: ayahNum,
          startMs: ayahStart,
          endMs: ayahEnd,
          words: List<TimedWord>.unmodifiable(canonicalWords),
        ),
      );
    }

    final maxPerOcc = <int, int>{};
    final maxPerWord = <int, int>{};
    for (final l in flatLetters) {
      final kOcc = SurahTimingData.packWordOccKey(l.ayah, l.wordPosition, l.occurrence);
      final prevOcc = maxPerOcc[kOcc] ?? 0;
      if (l.letterIndex > prevOcc) maxPerOcc[kOcc] = l.letterIndex;
      final kWord = SurahTimingData.packWordKey(l.ayah, l.wordPosition);
      final prevWord = maxPerWord[kWord] ?? 0;
      if (l.letterIndex > prevWord) maxPerWord[kWord] = l.letterIndex;
    }

    return SurahTimingData(
      surahNumber: surahNumber,
      ayahs: List<TimedAyah>.unmodifiable(ayahs),
      flatWords: List<TimedWord>.unmodifiable(flat),
      flatLetters: List<TimedLetter>.unmodifiable(flatLetters),
      maxLetterPerOcc: Map<int, int>.unmodifiable(maxPerOcc),
      maxLetterPerWord: Map<int, int>.unmodifiable(maxPerWord),
    );
  }

  /// O(log N) binary search for the currently active word at [positionMs].
  static TimedWord? findActiveWord(List<TimedWord> flatWords, int positionMs) {
    if (flatWords.isEmpty) return null;
    int lo = 0;
    int hi = flatWords.length - 1;
    int candidate = -1;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (flatWords[mid].startMs <= positionMs) {
        candidate = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (candidate < 0) return null;
    final w = flatWords[candidate];
    if (positionMs < w.endMs) return w;
    for (int j = candidate - 1; j >= 0 && j >= candidate - 4; j--) {
      final prev = flatWords[j];
      if (prev.startMs <= positionMs && positionMs < prev.endMs) return prev;
    }
    return positionMs <= w.endMs + 400 ? w : null;
  }

  /// O(log N) binary search for the currently active ayah number at [positionMs].
  static int? findActiveAyah(List<TimedAyah> ayahs, int positionMs) {
    if (ayahs.isEmpty) return null;
    int lo = 0;
    int hi = ayahs.length - 1;
    int candidate = -1;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (ayahs[mid].startMs <= positionMs) {
        candidate = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return candidate >= 0 ? ayahs[candidate].ayahNumber : null;
  }

  /// O(log N) binary search for the currently active letter at [positionMs].
  static TimedLetter? findActiveLetter(List<TimedLetter> flatLetters, int positionMs) {
    if (flatLetters.isEmpty) return null;
    int lo = 0;
    int hi = flatLetters.length - 1;
    int candidate = -1;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (flatLetters[mid].startMs <= positionMs) {
        candidate = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (candidate < 0) return null;
    final l = flatLetters[candidate];
    return positionMs <= l.endMs + 180 ? l : null;
  }

  /// Finds the active letter (or shared-span group of silent/assimilated letters from negative
  /// gapTick) for [ayah]/[wordPosition]/[occurrence] at [positionMs].
  static ({int firstIndex, int lastIndex, int startMs, int endMs})? findActiveLetterGroup(
    List<TimedLetter> flatLetters,
    int ayah,
    int wordPosition,
    int occurrence,
    int positionMs,
  ) {
    if (flatLetters.isEmpty) return null;
    int lo = 0;
    int hi = flatLetters.length - 1;
    int candidate = -1;
    while (lo <= hi) {
      final mid = (lo + hi) >> 1;
      if (flatLetters[mid].startMs <= positionMs) {
        candidate = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (candidate < 0) return null;
    final l = flatLetters[candidate];
    if (positionMs > l.endMs + 180 ||
        l.ayah != ayah ||
        l.wordPosition != wordPosition ||
        l.occurrence != occurrence) {
      return null;
    }
    int firstIdx = l.letterIndex;
    int lastIdx = l.letterIndex;
    for (int j = candidate - 1; j >= 0; j--) {
      final prev = flatLetters[j];
      if (prev.ayah != ayah ||
          prev.wordPosition != wordPosition ||
          prev.occurrence != occurrence ||
          prev.startMs != l.startMs ||
          prev.endMs != l.endMs) {
        break;
      }
      if (prev.letterIndex < firstIdx) firstIdx = prev.letterIndex;
      if (prev.letterIndex > lastIdx) lastIdx = prev.letterIndex;
    }
    return (firstIndex: firstIdx, lastIndex: lastIdx, startMs: l.startMs, endMs: l.endMs);
  }

  static bool _isTimingLetterCodeUnit(int cp) {
    // Arabic Unicode Lo letters + STANDALONE_SMALL {0670, 06E5, 06E6, 06E7, 06E8, 0654}
    if (cp == 0x0670 ||
        cp == 0x06E5 ||
        cp == 0x06E6 ||
        cp == 0x06E7 ||
        cp == 0x06E8 ||
        cp == 0x0654) {
      return true;
    }
    return (cp >= 0x0620 && cp <= 0x063F) ||
        (cp >= 0x0641 && cp <= 0x064A) ||
        (cp >= 0x066E && cp <= 0x066F) ||
        (cp >= 0x0671 && cp <= 0x06D3) ||
        cp == 0x06D5 ||
        (cp >= 0x06EE && cp <= 0x06EF) ||
        (cp >= 0x06FA && cp <= 0x06FC) ||
        cp == 0x06FF;
  }

  /// Maps 0-based timing letter indices to UTF-16 string offsets per TIMING_JSON_FORMAT.md §4.
  static List<int> letterOffsets(String word, {bool isQpc = true}) {
    final out = <int>[];
    final len = word.length;
    for (int i = 0; i < len; i++) {
      final cp = word.codeUnitAt(i);
      if (!_isTimingLetterCodeUnit(cp)) continue;
      // QPC (35:43:9): decomposes ئ into ي + ٔ
      if (isQpc && cp == 0x0654 && i > 0 && word.codeUnitAt(i - 1) == 0x064A) continue;
      out.add(i);
      // QPC (277 words): combines [ٔ + ا] into أٓ (U+0623 + U+0653)
      if (isQpc && cp == 0x0623 && i + 1 < len && word.codeUnitAt(i + 1) == 0x0653) {
        out.add(i);
      }
      // QPC (17:7:12): omits small waw ۥ in لِيَسُـُٔواْ
      if (isQpc && word == 'لِيَسُـُٔواْ' && cp == 0x0633) {
        out.add(i);
      }
    }
    return out;
  }

  void dispose() => _client.close();
}
