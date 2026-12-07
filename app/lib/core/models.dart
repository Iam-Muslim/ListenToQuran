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

  String displayName(AppLang lang) {
    if (lang == AppLang.ar && nameAr.trim().isNotEmpty) return nameAr;
    return nameEn.trim().isNotEmpty ? nameEn : slug;
  }

  /// Country is localized directly by the API (`/api/v1/reciters?lang=ar|en`).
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

    return Reciter(
      id: (json['id'] ?? json['slug'] ?? '').toString(),
      slug: (json['slug'] ?? '').toString(),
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
      timingBaseUrl: (json['timing_base_url'] ?? '').toString().trim(),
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
  }) {
    final numVal = (json['surah_number'] as num?)?.toInt() ??
        (json['number'] as num?)?.toInt() ??
        0;
    final pad = numVal.toString().padLeft(3, '0');
    return SurahAudio(
      number: numVal,
      nameEn: (json['name_en'] ?? 'Surah $numVal').toString(),
      nameAr: (json['name_ar'] ?? '').toString(),
      ayahs: (json['ayahs'] as num?)?.toInt() ?? 0,
      audioUrl: (json['stream_url'] ??
              json['audio_url'] ??
              '$baseUrl/audio/$reciterSlug/$pad')
          .toString(),
      downloadUrl: (json['audio_url'] ??
              json['download_url'] ??
              '$baseUrl/audio/$reciterSlug/$pad')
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

  factory PlaybackTrack.fromJson(Map<String, dynamic> json) {
    return PlaybackTrack(
      reciterSlug: (json['reciterSlug'] ?? '').toString(),
      reciterNameEn: (json['reciterNameEn'] ?? '').toString(),
      reciterNameAr: (json['reciterNameAr'] ?? '').toString(),
      surahNumber: (json['surahNumber'] as num?)?.toInt() ?? 0,
      surahNameEn: (json['surahNameEn'] ?? '').toString(),
      surahNameAr: (json['surahNameAr'] ?? '').toString(),
      streamUrl: (json['streamUrl'] ?? '').toString(),
      downloadUrl: (json['downloadUrl'] ?? '').toString(),
      timingBaseUrl: (json['timingBaseUrl'] ?? '').toString(),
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
      timingBaseUrl: reciter.timingBaseUrl,
    );
  }

  factory PlaybackTrack.fromSurahAndReciter(
    SurahInfo surah,
    Reciter reciter, {
    required String baseUrl,
  }) {
    final pad = surah.number.toString().padLeft(3, '0');
    final masterExt = reciter.masterFormat.trim().isNotEmpty
        ? reciter.masterFormat.trim()
        : 'flac';
    final rawMaster = reciter.masterBaseUrl.trim();
    final rawRefined = reciter.refinedBaseUrl.trim();
    final rawStream = reciter.streamBaseUrl.trim();
    final rawServer = reciter.server.trim();
    final serverBase = rawServer.isNotEmpty
        ? (rawServer.endsWith('/') ? rawServer : '$rawServer/')
        : '$baseUrl/audio/${reciter.slug}/';

    // Tier 2 -> Tier 3 fallback URL (flac_refined -> raw flac -> edge /audio/ redirect)
    final String fallbackUrl;
    if (reciter.hasRefinedForSurah(surah.number)) {
      final cleanRefined =
          rawRefined.endsWith('/') ? rawRefined.substring(0, rawRefined.length - 1) : rawRefined;
      fallbackUrl = '$cleanRefined/$pad.flac';
    } else if (rawMaster.isNotEmpty) {
      final cleanMaster =
          rawMaster.endsWith('/') ? rawMaster.substring(0, rawMaster.length - 1) : rawMaster;
      fallbackUrl = '$cleanMaster/$pad.$masterExt';
    } else {
      fallbackUrl = '$serverBase$pad';
    }

    // Tier 1 primary URL: fast-start M4A whenever available, else fallbackUrl
    final String streamUrl;
    if (reciter.hasStreamForSurah(surah.number)) {
      final cleanStream =
          rawStream.endsWith('/') ? rawStream.substring(0, rawStream.length - 1) : rawStream;
      final streamExt = reciter.streamFormat.trim().isNotEmpty
          ? reciter.streamFormat.trim()
          : 'm4a';
      streamUrl = '$cleanStream/$pad.$streamExt';
    } else {
      streamUrl = fallbackUrl;
    }
    final String downloadUrl = fallbackUrl;

    return PlaybackTrack(
      reciterSlug: reciter.slug,
      reciterNameEn: reciter.nameEn,
      reciterNameAr: reciter.nameAr,
      surahNumber: surah.number,
      surahNameEn: surah.nameEn,
      surahNameAr: surah.nameAr,
      streamUrl: streamUrl,
      downloadUrl: downloadUrl,
      timingBaseUrl: reciter.timingBaseUrl,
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
