import 'dart:collection';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import '../../core/models.dart';

typedef PlaylistJsonReader = String? Function();
typedef PlaylistJsonWriter = Future<void> Function(String rawJson);

/// Isolated Custom Playlists & Portable JSON Backup/Restore System.
class PlaylistSystem extends ChangeNotifier {
  final PlaylistJsonReader? _readJson;
  final PlaylistJsonWriter? _writeJson;
  final List<UserPlaylist> _playlists = [];
  late final UnmodifiableListView<UserPlaylist> _playlistsView =
      UnmodifiableListView<UserPlaylist>(_playlists);
  bool _disposed = false;

  PlaylistSystem({
    PlaylistJsonReader? readJson,
    PlaylistJsonWriter? writeJson,
  })  : _readJson = readJson,
        _writeJson = writeJson;

  List<UserPlaylist> get playlists => _playlistsView;

  static const String favoritesPlaylistId = 'favorites';

  void init() {
    final raw = _readJson?.call();
    if (raw == null || raw.isEmpty) return;
    importBackupJson(raw, persist: false);
  }

  int _findFavoritesIndex() {
    final byId = _playlists.indexWhere((p) => p.id == favoritesPlaylistId);
    if (byId >= 0) return byId;
    return _playlists.indexWhere((p) {
      final n = p.name.trim().toLowerCase();
      return n == 'my favorites' || n == 'favorites' || n == 'المفضلة' || n == 'مفضلتي';
    });
  }

  bool isFavoriteTrack(String saveKey) {
    final idx = _findFavoritesIndex();
    if (idx < 0) return false;
    return _playlists[idx].tracks.any((t) => t.saveKey == saveKey);
  }

  /// One-tap toggle into My Favorites (silently initializes the Favorites list on first tap, no dialog).
  Future<bool> toggleFavoriteTrack(PlaybackTrack track, {required bool isAr}) async {
    int idx = _findFavoritesIndex();
    if (idx < 0) {
      final fav = UserPlaylist(
        id: favoritesPlaylistId,
        name: isAr ? 'المفضلة' : 'My Favorites',
        tracks: [track],
      );
      _playlists.insert(0, fav);
      _notify();
      await _persist();
      return true;
    }
    final pl = _playlists[idx];
    final exists = pl.tracks.any((t) => t.saveKey == track.saveKey);
    if (exists) {
      _playlists[idx] = pl.copyWith(
        tracks: pl.tracks.where((t) => t.saveKey != track.saveKey).toList(growable: false),
      );
      _notify();
      await _persist();
      return false;
    } else {
      _playlists[idx] = pl.copyWith(tracks: [...pl.tracks, track]);
      _notify();
      await _persist();
      return true;
    }
  }

  Future<UserPlaylist> createPlaylist(String name) async {
    final trimmed = name.trim();
    final pl = UserPlaylist(
      id: DateTime.now().microsecondsSinceEpoch.toString(),
      name: trimmed.isEmpty ? 'Playlist ${_playlists.length + 1}' : trimmed,
      tracks: const [],
    );
    _playlists.add(pl);
    _notify();
    await _persist();
    return pl;
  }

  Future<void> deletePlaylist(String id) async {
    _playlists.removeWhere((p) => p.id == id);
    _notify();
    await _persist();
  }

  Future<void> renamePlaylist(String id, String newName) async {
    final trimmed = newName.trim();
    if (trimmed.isEmpty) return;
    final idx = _playlists.indexWhere((p) => p.id == id);
    if (idx < 0) return;
    _playlists[idx] = _playlists[idx].copyWith(name: trimmed);
    _notify();
    await _persist();
  }

  Future<void> reorderTrack(String playlistId, int oldIndex, int newIndex) async {
    final idx = _playlists.indexWhere((p) => p.id == playlistId);
    if (idx < 0) return;
    final pl = _playlists[idx];
    if (oldIndex < 0 || oldIndex >= pl.tracks.length) return;
    final list = List<PlaybackTrack>.of(pl.tracks);
    final item = list.removeAt(oldIndex);
    final target = newIndex.clamp(0, list.length);
    list.insert(target, item);
    _playlists[idx] = pl.copyWith(tracks: list);
    _notify();
    await _persist();
  }

  Future<void> addTrack(String playlistId, PlaybackTrack track) async {
    final idx = _playlists.indexWhere((p) => p.id == playlistId);
    if (idx < 0) return;
    final pl = _playlists[idx];
    if (pl.tracks.any((t) => t.saveKey == track.saveKey)) return;
    _playlists[idx] = pl.copyWith(tracks: [...pl.tracks, track]);
    _notify();
    await _persist();
  }

  Future<void> removeTrack(String playlistId, String saveKey) async {
    final idx = _playlists.indexWhere((p) => p.id == playlistId);
    if (idx < 0) return;
    final pl = _playlists[idx];
    _playlists[idx] = pl.copyWith(
      tracks: pl.tracks.where((t) => t.saveKey != saveKey).toList(growable: false),
    );
    _notify();
    await _persist();
  }

  String exportBackupJson() {
    return jsonEncode({
      'version': 1,
      'playlists': _playlists.map((p) => p.toJson()).toList(growable: false),
    });
  }

  Future<bool> importBackupJson(String rawJson, {bool persist = true}) async {
    try {
      final decoded = jsonDecode(rawJson);
      if (decoded is! Map<String, dynamic>) return false;
      final rawList = decoded['playlists'];
      if (rawList is! List) return false;
      final parsed = rawList
          .whereType<Map<String, dynamic>>()
          .map(UserPlaylist.fromJson)
          .where((p) => p.id.isNotEmpty)
          .toList();
      _playlists
        ..clear()
        ..addAll(parsed);
      _notify();
      if (persist) await _persist();
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> _persist() async {
    await _writeJson?.call(exportBackupJson());
  }

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}
