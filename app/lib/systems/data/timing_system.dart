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

class _Mp3ParsePayload {
  final int surahNumber;
  final Map<String, dynamic> wordJson;
  final Map<String, dynamic>? letterJson;
  final Map<int, Map<int, String>> textMap;
  const _Mp3ParsePayload(this.surahNumber, this.wordJson, this.letterJson, this.textMap);
}

SurahTimingData? _parseMp3QuranV4Payload(_Mp3ParsePayload p) {
  final data = p.wordJson['data'];
  if (data is! Map<String, dynamic>) return null;
  var textMap = p.textMap;
  if (textMap.isEmpty) {
    final textObj = data['text'];
    if (textObj is Map<String, dynamic>) {
      textMap = TimingSystem.parseMp3QuranAyahsPublic(textObj['ayahs']);
    }
  }
  if (textMap.isEmpty) return null;

  final flatLetters = <TimedLetter>[];
  final lData = p.letterJson?['data'];
  final rawLetters = lData is Map<String, dynamic> ? lData['letters'] : null;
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
  final rawWords = data['words'];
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

/// Isolated Word-by-Word Timing System.
/// Dynamically supports both:
/// - MP3Quran API v4 (`{timing_base_url}/surahs/{n}/word-timings?include=text`)
/// - Quran.com API v4 (`{timing_base_url}/{n}?segments=true`, supporting both `timestamps` & `verse_timings`)
///
/// Strict Quran Text Integrity (same pattern as Quran.com / Tibyan / ibnuh/quran):
/// - `ayahs[i].words` is built EXCLUSIVELY from the canonical Uthmani Quran text (exact count & order).
/// - `flatWords` is the chronological timing timeline. If a reciter repeats a word, the same
///   canonical word is re-highlighted in place — never duplicated or rewritten, and never omitted.
class _HostCircuitState {
  int consecutiveFailures = 0;
  DateTime? openUntil;
}

class TimingSystem {
  static const String _edgeTimingBaseUrl = 'https://listen2quraan.pages.dev/api/v1/timing';
  static const String _edgeTextBaseUrl = 'https://listen2quraan.pages.dev/api/v1/text';
  static const String _mp3QuranTextBaseUrl = 'https://api-staging.mp3quran.net/v4';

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

  /// Deterministic 32-bit FNV-1a hex hash (stable across Dart VM restarts and platforms).
  static String _stableHash(String input) {
    int hash = 0x811c9dc5;
    for (int i = 0; i < input.length; i++) {
      hash ^= input.codeUnitAt(i);
      hash = (hash * 0x01000193) & 0xffffffff;
    }
    return hash.toRadixString(16).padLeft(8, '0');
  }

  static String _cleanSlug(String slug) =>
      slug.trim().replaceAll(RegExp(r'[^a-zA-Z0-9_-]'), '_');

  /// Maps Arabic Extended-A open tanween (U+08F0..U+08F2, used by MP3Quran v4) to standard
  /// tanween (U+064B..U+064D) present in KFGQPC UthmanicHafs1Ver18.ttf so Flutter never
  /// falls back the last letter of tanween words to system Arial/Roboto.
  static String _normalizeForUthmanicFont(String input) {
    if (input.isEmpty) return input;
    return input
        .replaceAll('ࣰ', 'ً')
        .replaceAll('ࣱ', 'ٌ')
        .replaceAll('ࣲ', 'ٍ');
  }

  /// Synchronous RAM cache lookup so FutureBuilder paints cached timing on Frame 1 with zero spinner flash.
  SurahTimingData? getCachedTimingSync({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    final base = timingBaseUrl.trim();
    if (base.isEmpty || surahNumber < 1 || surahNumber > 114) return null;
    final cleanBase = base.endsWith('/') ? base.substring(0, base.length - 1) : base;
    final key = 'timing_${_cleanSlug(reciterSlug)}_${_stableHash(cleanBase)}_$surahNumber';
    return _memCache[key];
  }

  Future<SurahTimingData?> fetchSurahTiming({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    final base = timingBaseUrl.trim();
    if (base.isEmpty || surahNumber < 1 || surahNumber > 114) {
      return Future<SurahTimingData?>.value(null);
    }
    final cleanBase = base.endsWith('/') ? base.substring(0, base.length - 1) : base;
    final slugPart = _cleanSlug(reciterSlug);
    final urlHash = _stableHash(cleanBase);
    final key = 'timing_${slugPart}_${urlHash}_$surahNumber';

    final mem = _memCache[key];
    if (mem != null) return Future<SurahTimingData?>.value(mem);

    final existing = _inFlight[key];
    if (existing != null) return existing;

    final future = _loadTiming(
      reciterSlug: reciterSlug,
      cleanBase: cleanBase,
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

  /// Returns true only when the server explicitly answered HTTP 404 for this track's timing
  /// (so background auto-retry skips permanent 404s while still retrying transient outages).
  bool isPermanentlyUnavailable({
    required String reciterSlug,
    required String timingBaseUrl,
    required int surahNumber,
  }) {
    final base = timingBaseUrl.trim();
    if (base.isEmpty) return true;
    final cleanBase = base.endsWith('/') ? base.substring(0, base.length - 1) : base;
    final key = 'timing_${_cleanSlug(reciterSlug)}_${_stableHash(cleanBase)}_$surahNumber';
    return _permanent404Keys.contains(key);
  }

  /// Resets all per-host circuit breakers (called when OS network connectivity recovers)
  /// so a recovered API server can be probed immediately without waiting for cooldown.
  void resetCircuitBreakers() {
    _hostBreakers.clear();
  }

  bool _isHostCircuitOpen(String host) {
    final state = _hostBreakers[host];
    if (state == null || state.openUntil == null) return false;
    if (DateTime.now().isBefore(state.openUntil!)) return true;
    // Cooldown expired -> half-open: allow one probe through.
    state.openUntil = null;
    return false;
  }

  void _recordHostSuccess(String host) {
    _hostBreakers.remove(host);
  }

  void _recordHostFailure(String host) {
    final state = _hostBreakers.putIfAbsent(host, _HostCircuitState.new);
    state.consecutiveFailures++;
    // Capped cooldown (20s -> 40s -> 60s max) so user is never permanently stuck.
    final cooldownSec = state.consecutiveFailures == 1
        ? 20
        : (state.consecutiveFailures == 2 ? 40 : 60);
    state.openUntil = DateTime.now().add(Duration(seconds: cooldownSec));
  }

  /// Removes cached reciter-specific timing files when a reciter's offline downloads are deleted.
  Future<void> deleteReciterTimings(String reciterSlug) async {
    final prefix = 'timing_${_cleanSlug(reciterSlug)}_';
    _memCache.removeWhere((k, _) => k.startsWith(prefix));
    _permanent404Keys.removeWhere((k) => k.startsWith(prefix));
    await _deletePrefix?.call(prefix);
  }

  Future<SurahTimingData?> _loadTiming({
    required String reciterSlug,
    required String cleanBase,
    required int surahNumber,
    required String key,
  }) async {
    try {
      final lower = cleanBase.toLowerCase();
      final SurahTimingData? parsed;
      if (lower.contains('mp3quran.net')) {
        parsed = await _fetchMp3QuranV4(reciterSlug, cleanBase, surahNumber, key);
      } else if (lower.contains('quran.com') || lower.contains('qurancdn.com')) {
        parsed = await _fetchQuranComV4(cleanBase, surahNumber, key);
      } else {
        parsed = await _fetchMp3QuranV4(reciterSlug, cleanBase, surahNumber, key);
      }
      if (parsed != null && parsed.ayahs.isNotEmpty) {
        if (_memCache.length >= 4 && !_memCache.containsKey(key)) {
          _memCache.remove(_memCache.keys.first);
        }
        _memCache[key] = parsed;
        return parsed;
      }
      return null;
    } catch (e) {
      _log?.warn('TIMING', 'Failed to load word timing ($cleanBase #$surahNumber): $e');
      return null;
    }
  }

  /// Decodes small JSON inline and offloads large payloads (>32 KB, e.g. Al-Baqarah letter-timings)
  /// to a background isolate via `compute` so the UI thread stays jank-free.
  Future<Map<String, dynamic>?> _decodeOffMainIfLarge(String raw) {
    if (raw.length > 32768) {
      return compute(_decodeJsonMap, raw);
    }
    return Future<Map<String, dynamic>?>.value(_decodeJsonMap(raw));
  }

  /// Disk-first fetch with per-host half-open circuit breaker and exponential backoff.
  /// - Offline disk cache ALWAYS serves immediately even if the host circuit is open.
  /// - HTTP 404 never trips the host breaker and optionally marks a track permanently unavailable.
  /// - Transient outages trip a capped 20s -> 40s -> 60s breaker so rapid surah skips stay instant.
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

    // If this host already failed before, run a single half-open probe; otherwise up to 3 attempts.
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

  /// Parses MP3Quran API v4 `ayahs` array (`[[ayahNum, [[pos, uthmani, plain, id], ...]], ...]`)
  /// into canonical `{ayahNum: {pos: normalizedUthmaniWord}}`.
  static Map<int, Map<int, String>> parseMp3QuranAyahsPublic(dynamic rawAyahs) => _parseMp3QuranAyahs(rawAyahs);

  static Map<int, Map<int, String>> _parseMp3QuranAyahs(dynamic rawAyahs) {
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

  /// Single canonical Quran text source for ALL timing providers (MP3Quran v4, Quran.com v4, etc.):
  /// Fetches `GET /v4/surahs/{n}/text?riwayah=hafs` once per surah and persists it on disk under
  /// `mp3quran_text_hafs_surah_{n}` so it works 100% offline across every reciter.
  Future<Map<int, Map<int, String>>> _fetchMp3QuranTextMap(int surahNumber) async {
    final cacheKey = 'mp3quran_text_hafs_surah_$surahNumber';
    // Primary: 7-day Cloudflare edge-cached text API (~15-30ms); fallback: MP3Quran v4.
    var textJson = await _getCachedJson(
      cacheKey,
      Uri.parse('$_edgeTextBaseUrl/$surahNumber'),
      timeout: const Duration(seconds: 5),
    );
    textJson ??= await _getCachedJson(
      cacheKey,
      Uri.parse('$_mp3QuranTextBaseUrl/surahs/$surahNumber/text?riwayah=hafs'),
    );
    final data = textJson?['data'];
    if (data is Map<String, dynamic>) {
      return _parseMp3QuranAyahs(data['ayahs']);
    }
    return const {};
  }

  /// Parses MP3Quran API v4:
  /// - Canonical text from shared MP3Quran v4 `/v4/surahs/{n}/text?riwayah=hafs` (cached once per surah)
  /// - Word timings from `{cleanBase}/surahs/{n}/word-timings` (cached on disk per reciter+surah)
  /// - Letter timings from `{cleanBase}/surahs/{n}/letter-timings` (cached on disk per reciter+surah)
  Future<SurahTimingData?> _fetchMp3QuranV4(
    String reciterSlug,
    String cleanBase,
    int surahNumber,
    String cacheKey,
  ) async {
    final slug = reciterSlug.trim();
    final edgeWordUri = slug.isNotEmpty
        ? Uri.parse('$_edgeTimingBaseUrl/$slug/$surahNumber?level=word')
        : null;
    final edgeLetterUri = slug.isNotEmpty
        ? Uri.parse('$_edgeTimingBaseUrl/$slug/$surahNumber?level=letter')
        : null;
    final directWordUri = Uri.parse('$cleanBase/surahs/$surahNumber/word-timings');
    final directLetterUri = Uri.parse('$cleanBase/surahs/$surahNumber/letter-timings');

    Future<Map<String, dynamic>?> fetchWord() async {
      if (edgeWordUri != null) {
        final edge = await _getCachedJson(
          cacheKey,
          edgeWordUri,
          timeout: const Duration(seconds: 5),
        );
        if (edge != null && edge['data'] is Map<String, dynamic>) return edge;
      }
      return _getCachedJson(cacheKey, directWordUri, trackPermanent404: true);
    }

    Future<Map<String, dynamic>?> fetchLetter() async {
      if (edgeLetterUri != null) {
        final edge = await _getCachedJson(
          '${cacheKey}_letters',
          edgeLetterUri,
          timeout: const Duration(seconds: 4),
        );
        if (edge != null && edge['data'] is Map<String, dynamic>) return edge;
      }
      return _getCachedJson(
        '${cacheKey}_letters',
        directLetterUri,
        timeout: const Duration(seconds: 4),
      );
    }

    final results = await Future.wait<dynamic>([
      fetchWord(),
      fetchLetter(),
      _fetchMp3QuranTextMap(surahNumber),
    ]);
    final json = results[0] as Map<String, dynamic>?;
    final letterJson = results[1] as Map<String, dynamic>?;
    final textMap = results[2] as Map<int, Map<int, String>>;
    if (json == null) return null;

    final payload = _Mp3ParsePayload(surahNumber, json, letterJson, textMap);
    final rawLetters = (letterJson?['data'] is Map) ? (letterJson!['data']['letters']) : null;
    final isLarge = (rawLetters is List && rawLetters.length > 1500) || textMap.length > 40;
    if (isLarge) {
      return compute(_parseMp3QuranV4Payload, payload);
    }
    return _parseMp3QuranV4Payload(payload);
  }

  /// Parses Quran.com API v4 & QuranCDN QDC v4 word timings:
  /// - Canonical Quran text ALWAYS from MP3Quran API v4 (`/v4/surahs/{n}/text?riwayah=hafs`, cached on disk)
  /// - Timing timeline from `{cleanBase}/{n}?segments=true` (cached on disk per reciter+surah)
  Future<SurahTimingData?> _fetchQuranComV4(
    String cleanBase,
    int surahNumber,
    String cacheKey,
  ) async {
    final timingUri = Uri.parse('$cleanBase/$surahNumber?segments=true');
    final results = await Future.wait<dynamic>([
      _getCachedJson(cacheKey, timingUri, trackPermanent404: true),
      _fetchMp3QuranTextMap(surahNumber),
    ]);
    final timingJson = results[0] as Map<String, dynamic>?;
    final textMap = results[1] as Map<int, Map<int, String>>;
    if (timingJson == null || textMap.isEmpty) return null;

    final audioFile = timingJson['audio_file'];
    final dynamic timestamps = audioFile is Map<String, dynamic>
        ? (audioFile['timestamps'] ?? audioFile['verse_timings'])
        : (timingJson['timestamps'] ?? timingJson['verse_timings']);
    if (timestamps is! List) return null;

    final flat = <TimedWord>[];
    final ayahBounds = <int, (int, int)>{};
    for (final ts in timestamps.whereType<Map<String, dynamic>>()) {
      final verseKey = (ts['verse_key'] ?? '').toString();
      final parts = verseKey.split(':');
      final ayahNum = parts.length == 2 ? (int.tryParse(parts[1]) ?? 0) : 0;
      if (ayahNum <= 0) continue;
      final vFrom = (ts['timestamp_from'] as num?)?.toInt();
      final vTo = (ts['timestamp_to'] as num?)?.toInt();
      if (vFrom != null && vTo != null) {
        ayahBounds[ayahNum] = (vFrom, vTo);
      }
      final segs = ts['segments'];
      if (segs is! List) continue;
      for (final seg in segs) {
        if (seg is List &&
            seg.length >= 3 &&
            seg[0] is num &&
            seg[1] is num &&
            seg[2] is num) {
          final pos = (seg[0] as num).toInt();
          final startMs = (seg[1] as num).toInt();
          final endMs = (seg[2] as num).toInt();
          final wordText = textMap[ayahNum]?[pos];
          if (wordText == null || wordText.isEmpty) continue;
          flat.add(
            TimedWord(
              ayah: ayahNum,
              position: pos,
              text: wordText,
              startMs: startMs,
              endMs: endMs,
            ),
          );
          if (!ayahBounds.containsKey(ayahNum)) {
            ayahBounds[ayahNum] = (startMs, endMs);
          }
        }
      }
    }

    return _buildCanonicalSurahData(surahNumber, textMap, flat, ayahBounds);
  }

  /// Builds canonical, immutable ayahs strictly from `textMap` (exact Quran word count & order).
  /// Timing segments in `flat` map onto those canonical word positions by `(ayah, position)`:
  /// - Repeated recitation of a word adds a second entry in `flat` (re-highlighting the same word).
  /// - Missing timing on a word NEVER removes it from the ayah text.
  static SurahTimingData buildCanonicalSurahDataPublic(
    int surahNumber,
    Map<int, Map<int, String>> textMap,
    List<TimedWord> flat,
    Map<int, (int, int)> ayahBounds, {
    List<TimedLetter> flatLetters = const [],
  }) => _buildCanonicalSurahDataStatic(surahNumber, textMap, flat, ayahBounds, flatLetters: flatLetters);

  SurahTimingData _buildCanonicalSurahData(
    int surahNumber,
    Map<int, Map<int, String>> textMap,
    List<TimedWord> flat,
    Map<int, (int, int)> ayahBounds, {
    List<TimedLetter> flatLetters = const [],
  }) => _buildCanonicalSurahDataStatic(surahNumber, textMap, flat, ayahBounds, flatLetters: flatLetters);

  static SurahTimingData _buildCanonicalSurahDataStatic(
    int surahNumber,
    Map<int, Map<int, String>> textMap,
    List<TimedWord> flat,
    Map<int, (int, int)> ayahBounds, {
    List<TimedLetter> flatLetters = const [],
  }) {
    flat.sort((a, b) { final c = a.startMs.compareTo(b.startMs); return c != 0 ? c : a.endMs.compareTo(b.endMs); });

    // Record earliest known timing per canonical (ayah, position) for tap-to-seek.
    final firstTiming = <int, Map<int, TimedWord>>{};
    for (final tw in flat) {
      final byPos = firstTiming.putIfAbsent(tw.ayah, () => <int, TimedWord>{});
      byPos.putIfAbsent(tw.position, () => tw);
    }

    final ayahNumbers = textMap.keys.toList()..sort();
    final ayahs = <TimedAyah>[];
    for (final ayahNum in ayahNumbers) {
      final rawWords = textMap[ayahNum]!;
      final positions = rawWords.keys.toList()..sort();
      final bounds = ayahBounds[ayahNum];
      final ayahStart = bounds?.$1 ?? 0;
      final ayahEnd = bounds?.$2 ?? ayahStart;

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
  /// Uses Tibyan's proven 400ms trailing tolerance: avoids flickering between words
  /// while cleanly un-highlighting during long pauses between ayahs.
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
    // Check candidate and immediate neighbors for exact containment (handles overlapping repeat spans)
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

  /// O(log N) binary search for the currently active letter at [positionMs] (MP3Quran v4).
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

  void dispose() => _client.close();
}
