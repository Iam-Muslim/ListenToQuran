import 'dart:collection';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../core/models.dart';

/// Isolated Local Preferences, Bookmarks, Favorite Reciters, History, Session & Cache Store.
class StorageSystem extends ChangeNotifier {
  static const _kFavoriteReciters = 'l2q_favorite_reciters';
  static const _kRecentTracks = 'l2q_recent_tracks';
  static const _kThemeMode = 'l2q_theme_mode';
  static const _kLang = 'l2q_lang';
  static const _kWifiOnly = 'l2q_wifi_only';
  static const _kLosslessAudio = 'l2q_lossless_audio';
  static const _kWelcomeShown = 'l2q_welcome_shown';
  static const _kSession = 'l2q_session';
  static const _kPendingBatch = 'l2q_pending_batch';
  static const _kPlaylists = 'l2q_playlists';
  static const _kReciterColors = 'l2q_reciter_colors';
  static const _kPosPrefix = 'l2q_pos_';
  static const _kJsonPrefix = 'l2q_json_';
  static const _maxRecent = 25;

  final SharedPreferences _prefs;
  final List<String> _favoriteReciterSlugs;
  final List<PlaybackTrack> _recentTracks;
  final Map<String, int> _reciterColors;
  late final UnmodifiableListView<String> _favoriteReciterSlugsView =
      UnmodifiableListView<String>(_favoriteReciterSlugs);
  late final UnmodifiableListView<PlaybackTrack> _recentTracksView =
      UnmodifiableListView<PlaybackTrack>(_recentTracks);
  AppThemeMode _themeMode;
  AppLang _lang;
  bool _wifiOnlyDownloads;
  bool _losslessAudio;

  StorageSystem._(
    this._prefs,
    this._favoriteReciterSlugs,
    this._recentTracks,
    this._reciterColors,
    this._themeMode,
    this._lang,
    this._wifiOnlyDownloads,
    this._losslessAudio,
  );

  static Future<StorageSystem> init() async {
    final prefs = await SharedPreferences.getInstance();
    final favReciters =
        List<String>.from(prefs.getStringList(_kFavoriteReciters) ?? const <String>[]);

    // Initialize Theme (Black / White) from device OS on first launch.
    final savedTheme = prefs.getString(_kThemeMode);
    final AppThemeMode themeMode;
    if (savedTheme == 'black') {
      themeMode = AppThemeMode.black;
    } else if (savedTheme == 'white') {
      themeMode = AppThemeMode.white;
    } else {
      final osDark = PlatformDispatcher.instance.platformBrightness == Brightness.dark;
      themeMode = osDark ? AppThemeMode.black : AppThemeMode.white;
    }

    // Initialize Language (AR / EN) from device OS locale on first launch.
    final savedLang = prefs.getString(_kLang);
    final AppLang lang;
    if (savedLang == 'ar') {
      lang = AppLang.ar;
    } else if (savedLang == 'en') {
      lang = AppLang.en;
    } else {
      final osCode = PlatformDispatcher.instance.locale.languageCode.toLowerCase();
      lang = osCode == 'ar' ? AppLang.ar : AppLang.en;
    }

    final wifiOnly = prefs.getBool(_kWifiOnly) ?? false;
    final losslessAudio = prefs.getBool(_kLosslessAudio) ?? false;

    final recent = <PlaybackTrack>[];
    final rawRecent = prefs.getString(_kRecentTracks);
    if (rawRecent != null && rawRecent.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawRecent);
        if (decoded is List) {
          recent.addAll(
            decoded
                .whereType<Map<String, dynamic>>()
                .map(PlaybackTrack.fromJson),
          );
        }
      } catch (_) {}
    }

    final colors = <String, int>{};
    final rawColors = prefs.getString(_kReciterColors);
    if (rawColors != null && rawColors.isNotEmpty) {
      try {
        final decoded = jsonDecode(rawColors);
        if (decoded is Map) {
          for (final entry in decoded.entries) {
            if (entry.value is num) {
              colors[entry.key.toString()] = (entry.value as num).toInt();
            }
          }
        }
      } catch (_) {}
    }

    return StorageSystem._(
      prefs,
      favReciters,
      recent,
      colors,
      themeMode,
      lang,
      wifiOnly,
      losslessAudio,
    );
  }

  Map<String, int> get reciterColorOverrides => Map<String, int>.unmodifiable(_reciterColors);

  Future<void> setReciterColorIndex(String slug, int paletteIndex) async {
    _reciterColors[slug] = paletteIndex;
    notifyListeners();
    await _prefs.setString(_kReciterColors, jsonEncode(_reciterColors));
  }

  AppThemeMode get themeMode => _themeMode;
  AppLang get lang => _lang;
  bool get wifiOnlyDownloads => _wifiOnlyDownloads;
  bool get losslessAudio => _losslessAudio;
  bool get hasSeenWelcome => _prefs.getBool(_kWelcomeShown) ?? false;
  /// Automatic 5 GB ceiling for temporary streamed cache (manual downloads are uncapped).
  int get streamCacheLimitBytes => 5 * 1024 * 1024 * 1024;
  List<String> get favoriteReciterSlugs => _favoriteReciterSlugsView;
  List<PlaybackTrack> get recentTracks => _recentTracksView;

  bool isFavoriteReciter(String slug) => _favoriteReciterSlugs.contains(slug);

  Future<void> toggleFavoriteReciter(String slug) async {
    if (_favoriteReciterSlugs.contains(slug)) {
      _favoriteReciterSlugs.remove(slug);
    } else {
      _favoriteReciterSlugs.insert(0, slug);
    }
    notifyListeners();
    await _prefs.setStringList(_kFavoriteReciters, _favoriteReciterSlugs);
  }

  Future<void> recordRecentTrack(PlaybackTrack track) async {
    _recentTracks.removeWhere((t) => t.saveKey == track.saveKey);
    _recentTracks.insert(0, track);
    if (_recentTracks.length > _maxRecent) {
      _recentTracks.removeRange(_maxRecent, _recentTracks.length);
    }
    notifyListeners();
    await _prefs.setString(
      _kRecentTracks,
      jsonEncode(_recentTracks.map((t) => t.toJson()).toList(growable: false)),
    );
  }

  Future<void> clearRecentTracks() async {
    _recentTracks.clear();
    notifyListeners();
    await _prefs.remove(_kRecentTracks);
  }

  Future<void> setThemeMode(AppThemeMode mode) async {
    if (_themeMode == mode) return;
    _themeMode = mode;
    notifyListeners();
    await _prefs.setString(_kThemeMode, mode.name);
  }

  Future<void> setLang(AppLang value) async {
    if (_lang == value) return;
    _lang = value;
    notifyListeners();
    await _prefs.setString(_kLang, value.name);
  }

  Future<void> setWifiOnlyDownloads(bool value) async {
    _wifiOnlyDownloads = value;
    notifyListeners();
    await _prefs.setBool(_kWifiOnly, value);
  }

  Future<void> setLosslessAudio(bool value) async {
    if (_losslessAudio == value) return;
    _losslessAudio = value;
    notifyListeners();
    await _prefs.setBool(_kLosslessAudio, value);
  }

  Future<void> markWelcomeSeen() async {
    await _prefs.setBool(_kWelcomeShown, true);
  }

  int readPositionMs(String saveKey) => _prefs.getInt('$_kPosPrefix$saveKey') ?? 0;

  Future<void> savePositionMs(String saveKey, int positionMs) async {
    await _prefs.setInt('$_kPosPrefix$saveKey', positionMs);
  }

  String? readPlaylistsJson() => _prefs.getString(_kPlaylists);

  Future<void> writePlaylistsJson(String rawJson) async {
    await _prefs.setString(_kPlaylists, rawJson);
  }

  String? readCachedJson(String key) => _prefs.getString('$_kJsonPrefix$key');

  Future<void> writeCachedJson(String key, String rawJson) async {
    await _prefs.setString('$_kJsonPrefix$key', rawJson);
  }

  Future<void> clearCachedApiJson() async {
    const apiPrefix = '${_kJsonPrefix}api_';
    final staleKeys = _prefs.getKeys().where((k) => k.startsWith(apiPrefix)).toList();
    for (final k in staleKeys) {
      await _prefs.remove(k);
    }
  }

  PlaybackSessionSnapshot? readSession() {
    final raw = _prefs.getString(_kSession);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return PlaybackSessionSnapshot.fromJson(decoded);
      }
    } catch (_) {}
    return null;
  }

  Future<void> saveSession(PlaybackSessionSnapshot snapshot) async {
    await _prefs.setString(_kSession, jsonEncode(snapshot.toJson()));
  }

  (String, List<PlaybackTrack>)? readPendingBatch() {
    final raw = _prefs.getString(_kPendingBatch);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        final slug = (decoded['reciterSlug'] ?? '').toString();
        final rawTracks = decoded['tracks'];
        if (slug.isNotEmpty && rawTracks is List) {
          final tracks = rawTracks
              .whereType<Map<String, dynamic>>()
              .map(PlaybackTrack.fromJson)
              .toList(growable: false);
          return (slug, tracks);
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> writePendingBatch(
    String? reciterSlug,
    List<PlaybackTrack> tracks,
  ) async {
    if (reciterSlug == null || tracks.isEmpty) {
      await _prefs.remove(_kPendingBatch);
      return;
    }
    await _prefs.setString(
      _kPendingBatch,
      jsonEncode({
        'reciterSlug': reciterSlug,
        'tracks': tracks.map((t) => t.toJson()).toList(growable: false),
      }),
    );
  }
}
