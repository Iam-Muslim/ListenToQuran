// Pure immutable domain models.
// Zero Flutter, HTTP, storage, or audio imports.

enum AppLang { en, ar }

enum AppThemeMode { white, black }

enum PlaybackRepeatMode { off, one, all }

enum PlaybackStatus {
  idle,
  loading,
  playing,
  paused,
  buffering,
  reconnecting,
  completed,
  error,
}

class ApiResult<T> {
  final T data;
  final bool isFromOfflineCache;

  const ApiResult({
    required this.data,
    this.isFromOfflineCache = false,
  });
}

class HealthInfo {
  final String status;
  final String version;
  final String updated;
  final int totalReciters;
  final int totalSurahs;

  const HealthInfo({
    required this.status,
    this.version = '',
    required this.updated,
    required this.totalReciters,
    required this.totalSurahs,
  });

  factory HealthInfo.fromJson(Map<String, dynamic> json) {
    return HealthInfo(
      status: (json['status'] ?? 'unknown').toString(),
      version: (json['version'] ?? '').toString(),
      updated: (json['updated'] ?? '').toString(),
      totalReciters: (json['total_reciters'] as num?)?.toInt() ?? 0,
      totalSurahs: (json['total_surahs'] as num?)?.toInt() ?? 0,
    );
  }
}

const String _timingApiOrigin = 'https://listen2quraan.pages.dev';

class Reciter {
  final String id;
  final String slug;
  final String nameEn;
  final String nameAr;
  final String country;
  final String server;
  final String masterBaseUrl;
  final String refinedBaseUrl;
  final String streamBaseUrl;
  final String streamFormat;
  final String masterFormat;
  final bool hasTiming;
  final List<int> timingAvailableSurahs;
  final String timingBaseUrl;
  final int surahTotal;
  final bool recommended;
  final List<int> availableSurahs;
  final List<int>? streamAvailableSurahs;
  final List<int>? refinedAvailableSurahs;

  const Reciter({
    required this.id,
    required this.slug,
    required this.nameEn,
    required this.nameAr,
    required this.country,
    this.server = '',
    this.masterBaseUrl = '',
    this.refinedBaseUrl = '',
    this.streamBaseUrl = '',
    this.streamFormat = 'm4a',
    this.masterFormat = 'flac',
    this.hasTiming = false,
    this.timingAvailableSurahs = const [],
    this.timingBaseUrl = '',
    required this.surahTotal,
    required this.recommended,
    required this.availableSurahs,
    this.streamAvailableSurahs,
    this.refinedAvailableSurahs,
  });

  bool hasSurah(int surahNumber) =>
      availableSurahs.isEmpty ? surahTotal > 0 : availableSurahs.contains(surahNumber);

  bool hasStreamForSurah(int surahNumber) {
    if (streamBaseUrl.trim().isEmpty) return false;
    final list = streamAvailableSurahs;
    return list == null ? true : list.contains(surahNumber);
  }

  bool hasRefinedForSurah(int surahNumber) {
    if (refinedBaseUrl.trim().isEmpty) return false;
    final list = refinedAvailableSurahs;
    return list != null && list.contains(surahNumber);
  }

  bool hasTimingForSurah(int surahNumber) {
    if (!hasTiming || slug.trim().isEmpty) return false;
    if (timingAvailableSurahs.isEmpty) return true;
    return timingAvailableSurahs.contains(surahNumber);
  }

  /// Single canonical 3-tier audio URL resolver (M4A -> flac_refined -> raw FLAC -> edge /audio/).
  /// Shared by both `ApiSystem.fetchReciterSurahs` and `PlaybackTrack.fromSurahAndReciter`.
  ({String streamUrl, String fallbackUrl}) resolveAudioUrls(
    int surahNumber, {
    required String baseUrl,
  }) {
    final pad = surahNumber.toString().padLeft(3, '0');
    final masterExt = masterFormat.trim().isNotEmpty ? masterFormat.trim() : 'flac';
    final rawMaster = masterBaseUrl.trim();
    final rawRefined = refinedBaseUrl.trim();
    final rawStream = streamBaseUrl.trim();


    final String fallbackUrl;
    if (hasRefinedForSurah(surahNumber)) {
      final cleanRefined =
          rawRefined.endsWith('/') ? rawRefined.substring(0, rawRefined.length - 1) : rawRefined;
      fallbackUrl = '$cleanRefined/$pad.flac';
    } else if (rawMaster.isNotEmpty) {
      final cleanMaster =
          rawMaster.endsWith('/') ? rawMaster.substring(0, rawMaster.length - 1) : rawMaster;
      fallbackUrl = '$cleanMaster/$pad.$masterExt';
    } else {
      fallbackUrl = '$baseUrl/audio/flac/$slug/$pad';
    }

    final String streamUrl;
    if (hasStreamForSurah(surahNumber)) {
      final cleanStream =
          rawStream.endsWith('/') ? rawStream.substring(0, rawStream.length - 1) : rawStream;
      final streamExt = streamFormat.trim().isNotEmpty ? streamFormat.trim() : 'm4a';
      streamUrl = '$cleanStream/$pad.$streamExt';
    } else {
      streamUrl = fallbackUrl;
    }

    return (streamUrl: streamUrl, fallbackUrl: fallbackUrl);
  }

  String displayName(AppLang lang) {
    if (lang == AppLang.ar && nameAr.trim().isNotEmpty) return nameAr;
    return nameEn.trim().isNotEmpty ? nameEn : slug;
  }

  /// Country is localized from the static v1 catalog (`country_en` / `country_ar`).
  String displayCountry(AppLang lang) => country.trim();

  factory Reciter.fromJson(Map<String, dynamic> json) {
    final rawList = json['available_surahs'];
    List<int> parsedSurahs = const [];
    if (rawList is List) {
      parsedSurahs = rawList
          .map((e) => e is int ? e : int.tryParse('$e'))
          .whereType<int>()
          .toList(growable: false);
    } else if (json['surah_list'] is String &&
        (json['surah_list'] as String).isNotEmpty) {
      parsedSurahs = (json['surah_list'] as String)
          .split(',')
          .map((e) => int.tryParse(e.trim()))
          .whereType<int>()
          .toList(growable: false);
    }

    final slug = (json['slug'] ?? json['id'] ?? '').toString().trim();
    final rawTimingSurahs = json['timing_available_surahs'];
    final parsedTimingSurahs = rawTimingSurahs is List
        ? rawTimingSurahs
            .map((e) => e is int ? e : int.tryParse('$e'))
            .whereType<int>()
            .toList(growable: false)
        : const <int>[];
    final hasTiming = json['has_timing'] == true || parsedTimingSurahs.isNotEmpty;
    final unifiedTimingBase =
        (hasTiming && slug.isNotEmpty) ? '$_timingApiOrigin/timing/$slug' : '';

    return Reciter(
      id: (json['id'] ?? slug).toString(),
      slug: slug,
      nameEn: (json['name_en'] ?? '').toString(),
      nameAr: (json['name_ar'] ?? '').toString(),
      country: (json['country'] ?? '').toString(),
      server: (json['server'] ?? '').toString(),
      masterBaseUrl: (json['master_base_url'] ?? json['base_url'] ?? '')
          .toString()
          .trim(),
      refinedBaseUrl: (json['refined_base_url'] ?? '').toString().trim(),
      streamBaseUrl: (json['stream_base_url'] ?? '').toString().trim(),
      streamFormat:
          (json['stream_format'] ?? 'm4a').toString().replaceAll('.', '').trim(),
      masterFormat:
          (json['master_format'] ?? 'flac').toString().replaceAll('.', '').trim(),
      hasTiming: hasTiming,
      timingAvailableSurahs: parsedTimingSurahs,
      timingBaseUrl: unifiedTimingBase,
      surahTotal: (json['surah_total'] as num?)?.toInt() ?? parsedSurahs.length,
      recommended: json['recommended'] == true,
      availableSurahs: parsedSurahs,
      streamAvailableSurahs: json['stream_available_surahs'] is List
          ? (json['stream_available_surahs'] as List)
              .map((e) => e is int ? e : int.tryParse('$e'))
              .whereType<int>()
              .toList(growable: false)
          : null,
      refinedAvailableSurahs: json['refined_available_surahs'] is List
          ? (json['refined_available_surahs'] as List)
              .map((e) => e is int ? e : int.tryParse('$e'))
              .whereType<int>()
              .toList(growable: false)
          : null,
    );
  }
}

class SurahInfo {
  final int number;
  final String nameEn;
  final String nameAr;
  final int ayahs;

  const SurahInfo({
    required this.number,
    required this.nameEn,
    required this.nameAr,
    required this.ayahs,
  });

  String displayName(AppLang lang) {
    if (lang == AppLang.ar && nameAr.trim().isNotEmpty) return nameAr;
    return nameEn.trim().isNotEmpty ? nameEn : 'Surah $number';
  }

  factory SurahInfo.fromJson(Map<String, dynamic> json) {
    final n = (json['number'] as num?)?.toInt() ?? 0;
    return SurahInfo(
      number: n,
      nameEn: (json['name_en'] ?? 'Surah $n').toString(),
      nameAr: (json['name_ar'] ?? '').toString(),
      ayahs: (json['ayahs'] as num?)?.toInt() ?? 0,
    );
  }
}

class SurahAudio {
  final int number;
  final String nameEn;
  final String nameAr;
  final int ayahs;
  final String audioUrl;
  final String downloadUrl;

  const SurahAudio({
    required this.number,
    required this.nameEn,
    required this.nameAr,
    required this.ayahs,
    required this.audioUrl,
    required this.downloadUrl,
  });

  String displayName(AppLang lang) {
    if (lang == AppLang.ar && nameAr.trim().isNotEmpty) return nameAr;
    return nameEn.trim().isNotEmpty ? nameEn : 'Surah $number';
  }

  factory SurahAudio.fromJson(
    Map<String, dynamic> json, {
    required String baseUrl,
    required String reciterSlug,
    SurahInfo? surahInfo,
  }) {
    final numVal = (json['surah'] as num?)?.toInt() ??
        (json['surah_number'] as num?)?.toInt() ??
        (json['number'] as num?)?.toInt() ??
        0;
    final pad = numVal.toString().padLeft(3, '0');
    return SurahAudio(
      number: numVal,
      nameEn: (json['name_en'] ?? surahInfo?.nameEn ?? 'Surah $numVal').toString(),
      nameAr: (json['name_ar'] ?? surahInfo?.nameAr ?? '').toString(),
      ayahs: (json['ayahs'] as num?)?.toInt() ?? surahInfo?.ayahs ?? 0,
      audioUrl: (json['stream_url'] ??
              json['url'] ??
              json['audio_url'] ??
              '$baseUrl/audio/$reciterSlug/$pad')
          .toString(),
      downloadUrl: (json['master_url'] ??
              json['download_url'] ??
              json['audio_url'] ??
              '$baseUrl/audio/flac/$reciterSlug/$pad')
          .toString(),
    );
  }
}

class PlaybackTrack {
  final String reciterSlug;
  final String reciterNameEn;
  final String reciterNameAr;
  final int surahNumber;
  final String surahNameEn;
  final String surahNameAr;
  final String streamUrl;
  final String downloadUrl;
  final String timingBaseUrl;

  const PlaybackTrack({
    required this.reciterSlug,
    required this.reciterNameEn,
    required this.reciterNameAr,
    required this.surahNumber,
    required this.surahNameEn,
    required this.surahNameAr,
    required this.streamUrl,
    required this.downloadUrl,
    this.timingBaseUrl = '',
  });

  String get saveKey => '${reciterSlug}_$surahNumber';

  /// Unified M4A-first resolver for BOTH streaming and downloading.
  /// Only uses `downloadUrl` (refined FLAC / FLAC / edge fallback) when `useFallback` is true
  /// or when `streamUrl` is empty / unsupported natively on iOS.
  String resolveAudioUrl({bool useFallback = false, bool iosNativeOnly = false}) {
    if (useFallback) {
      return downloadUrl.trim().isNotEmpty ? downloadUrl : streamUrl;
    }
    final preferred = streamUrl.trim().isNotEmpty ? streamUrl : downloadUrl;
    if (iosNativeOnly) {
      final lower = preferred.toLowerCase();
      final isIosSafe =
          lower.endsWith('.m4a') || lower.endsWith('.flac') || lower.endsWith('.mp3') || lower.contains('/audio/');
      if (!isIosSafe && downloadUrl.trim().isNotEmpty) {
        return downloadUrl;
      }
    }
    return preferred;
  }

  String title(AppLang lang) =>
      lang == AppLang.ar && surahNameAr.isNotEmpty ? surahNameAr : surahNameEn;

  String subtitle(AppLang lang) =>
      lang == AppLang.ar && reciterNameAr.isNotEmpty ? reciterNameAr : reciterNameEn;

  Map<String, dynamic> toJson() => {
        'reciterSlug': reciterSlug,
        'reciterNameEn': reciterNameEn,
        'reciterNameAr': reciterNameAr,
        'surahNumber': surahNumber,
        'surahNameEn': surahNameEn,
        'surahNameAr': surahNameAr,
        'streamUrl': streamUrl,
        'downloadUrl': downloadUrl,
        'timingBaseUrl': timingBaseUrl,
      };

  static String _migrateAudioUrl(
    String raw, {
    required String slug,
    required int surahNumber,
    required bool isFallback,
  }) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return '';
    final renamed = trimmed.replaceAll(
      'TheGreatQuran/Quran-recite2text',
      'TheGreatQuran/Listen2Quran',
    );
    if (slug.isNotEmpty &&
        surahNumber > 0 &&
        (renamed.contains('/api/stream/') || renamed.contains('/api/download/'))) {
      final pad = surahNumber.toString().padLeft(3, '0');
      return isFallback
          ? '$_timingApiOrigin/audio/flac/$slug/$pad'
          : '$_timingApiOrigin/audio/$slug/$pad';
    }
    return renamed;
  }

  static String _migrateTimingUrl(String raw, {required String slug}) {
    final trimmed = raw.trim();
    if (trimmed.isEmpty || slug.isEmpty) return '';
    if (trimmed.startsWith('$_timingApiOrigin/timing/')) return trimmed;
    return '$_timingApiOrigin/timing/$slug';
  }

  factory PlaybackTrack.fromJson(Map<String, dynamic> json) {
    final slug = (json['reciterSlug'] ?? '').toString();
    final surahNum = (json['surahNumber'] as num?)?.toInt() ?? 0;
    return PlaybackTrack(
      reciterSlug: slug,
      reciterNameEn: (json['reciterNameEn'] ?? '').toString(),
      reciterNameAr: (json['reciterNameAr'] ?? '').toString(),
      surahNumber: surahNum,
      surahNameEn: (json['surahNameEn'] ?? '').toString(),
      surahNameAr: (json['surahNameAr'] ?? '').toString(),
      streamUrl: _migrateAudioUrl(
        (json['streamUrl'] ?? '').toString(),
        slug: slug,
        surahNumber: surahNum,
        isFallback: false,
      ),
      downloadUrl: _migrateAudioUrl(
        (json['downloadUrl'] ?? '').toString(),
        slug: slug,
        surahNumber: surahNum,
        isFallback: true,
      ),
      timingBaseUrl: _migrateTimingUrl(
        (json['timingBaseUrl'] ?? '').toString(),
        slug: slug,
      ),
    );
  }

  factory PlaybackTrack.fromReciterAndSurah(Reciter reciter, SurahAudio surah) {
    return PlaybackTrack(
      reciterSlug: reciter.slug,
      reciterNameEn: reciter.nameEn,
      reciterNameAr: reciter.nameAr,
      surahNumber: surah.number,
      surahNameEn: surah.nameEn,
      surahNameAr: surah.nameAr,
      streamUrl: surah.audioUrl,
      downloadUrl: surah.downloadUrl,
      timingBaseUrl: reciter.hasTimingForSurah(surah.number) ? reciter.timingBaseUrl : '',
    );
  }

  factory PlaybackTrack.fromSurahAndReciter(
    SurahInfo surah,
    Reciter reciter, {
    required String baseUrl,
  }) {
    final urls = reciter.resolveAudioUrls(surah.number, baseUrl: baseUrl);
    return PlaybackTrack(
      reciterSlug: reciter.slug,
      reciterNameEn: reciter.nameEn,
      reciterNameAr: reciter.nameAr,
      surahNumber: surah.number,
      surahNameEn: surah.nameEn,
      surahNameAr: surah.nameAr,
      streamUrl: urls.streamUrl,
      downloadUrl: urls.fallbackUrl,
      timingBaseUrl: reciter.hasTimingForSurah(surah.number) ? reciter.timingBaseUrl : '',
    );
  }
}

class TimedWord {
  final int ayah;
  final int position;
  final String text;
  final int startMs;
  final int endMs;
  final int occurrence;

  const TimedWord({
    required this.ayah,
    required this.position,
    required this.text,
    required this.startMs,
    required this.endMs,
    this.occurrence = 1,
  });
}

class TimedAyah {
  final int ayahNumber;
  final int startMs;
  final int endMs;
  final List<TimedWord> words;

  const TimedAyah({
    required this.ayahNumber,
    required this.startMs,
    required this.endMs,
    required this.words,
  });
}

class TimedLetter {
  final int ayah;
  final int wordPosition;
  final int letterIndex;
  final int startMs;
  final int endMs;
  final int occurrence;

  const TimedLetter({
    required this.ayah,
    required this.wordPosition,
    required this.letterIndex,
    required this.startMs,
    required this.endMs,
    this.occurrence = 1,
  });
}

class SurahTimingData {
  final int surahNumber;
  final List<TimedAyah> ayahs;
  final List<TimedWord> flatWords;
  final List<TimedLetter> flatLetters;
  /// Packed `(ayah << 18) | ((wordPos & 0xFFF) << 6) | (occ & 0x3F)` -> max letterIndex.
  final Map<int, int> maxLetterPerOcc;
  /// Packed `(ayah << 12) | (wordPos & 0xFFF)` -> max letterIndex.
  final Map<int, int> maxLetterPerWord;

  static int packWordOccKey(int ayah, int wordPos, int occ) =>
      (ayah << 18) | ((wordPos & 0xFFF) << 6) | (occ & 0x3F);

  static int packWordKey(int ayah, int wordPos) =>
      (ayah << 12) | (wordPos & 0xFFF);

  const SurahTimingData({
    required this.surahNumber,
    required this.ayahs,
    required this.flatWords,
    this.flatLetters = const [],
    this.maxLetterPerOcc = const {},
    this.maxLetterPerWord = const {},
  });
}

class PlaybackSessionSnapshot {
  final List<PlaybackTrack> queue;
  final int currentIndex;
  final PlaybackRepeatMode repeatMode;
  final int durationMs;

  const PlaybackSessionSnapshot({
    required this.queue,
    required this.currentIndex,
    required this.repeatMode,
    this.durationMs = 0,
  });

  Map<String, dynamic> toJson() => {
        'queue': queue.map((t) => t.toJson()).toList(growable: false),
        'currentIndex': currentIndex,
        'repeatMode': repeatMode.name,
        'durationMs': durationMs,
      };

  factory PlaybackSessionSnapshot.fromJson(Map<String, dynamic> json) {
    final rawQ = json['queue'];
    final queue = rawQ is List
        ? rawQ
            .whereType<Map<String, dynamic>>()
            .map(PlaybackTrack.fromJson)
            .toList(growable: false)
        : const <PlaybackTrack>[];
    final repStr = (json['repeatMode'] ?? 'off').toString();
    final rep = PlaybackRepeatMode.values.firstWhere(
      (e) => e.name == repStr,
      orElse: () => PlaybackRepeatMode.off,
    );
    return PlaybackSessionSnapshot(
      queue: queue,
      currentIndex: (json['currentIndex'] as num?)?.toInt() ?? 0,
      repeatMode: rep,
      durationMs: (json['durationMs'] as num?)?.toInt() ?? 0,
    );
  }
}

class UserPlaylist {
  final String id;
  final String name;
  final List<PlaybackTrack> tracks;

  const UserPlaylist({
    required this.id,
    required this.name,
    required this.tracks,
  });

  UserPlaylist copyWith({String? name, List<PlaybackTrack>? tracks}) {
    return UserPlaylist(
      id: id,
      name: name ?? this.name,
      tracks: tracks ?? this.tracks,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'tracks': tracks.map((t) => t.toJson()).toList(growable: false),
      };

  factory UserPlaylist.fromJson(Map<String, dynamic> json) {
    final raw = json['tracks'];
    final tracks = raw is List
        ? raw
            .whereType<Map<String, dynamic>>()
            .map(PlaybackTrack.fromJson)
            .toList(growable: false)
        : const <PlaybackTrack>[];
    return UserPlaylist(
      id: (json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      tracks: tracks,
    );
  }
}
