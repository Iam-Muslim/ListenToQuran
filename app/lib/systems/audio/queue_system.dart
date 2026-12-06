import 'dart:collection';
import 'package:flutter/foundation.dart';
import '../../core/models.dart';

/// Isolated Queue & "Next Up" Manager (modeled after Finamp's QueueService).
/// Pure state transitions with zero audio plugin or UI dependencies.
class QueueSystem extends ChangeNotifier {
  final List<PlaybackTrack> _tracks = [];
  late final UnmodifiableListView<PlaybackTrack> _tracksView =
      UnmodifiableListView<PlaybackTrack>(_tracks);
  int _currentIndex = -1;
  PlaybackRepeatMode _repeatMode = PlaybackRepeatMode.off;
  bool _disposed = false;

  List<PlaybackTrack> get tracks => _tracksView;
  int get currentIndex => _currentIndex;
  PlaybackRepeatMode get repeatMode => _repeatMode;
  bool get isEmpty => _tracks.isEmpty;

  PlaybackTrack? get currentTrack =>
      (_currentIndex >= 0 && _currentIndex < _tracks.length)
          ? _tracks[_currentIndex]
          : null;

  bool get hasNext =>
      _tracks.isNotEmpty &&
      (_currentIndex < _tracks.length - 1 || _repeatMode == PlaybackRepeatMode.all);

  bool get hasPrevious =>
      _tracks.isNotEmpty && (_currentIndex > 0 || _repeatMode == PlaybackRepeatMode.all);

  void replaceQueue(List<PlaybackTrack> items, {int startIndex = 0}) {
    _tracks
      ..clear()
      ..addAll(items);
    _currentIndex = _tracks.isEmpty ? -1 : startIndex.clamp(0, _tracks.length - 1);
    _notify();
  }

  void restore({
    required List<PlaybackTrack> items,
    required int currentIndex,
    required PlaybackRepeatMode repeatMode,
  }) {
    _tracks
      ..clear()
      ..addAll(items);
    _currentIndex = _tracks.isEmpty ? -1 : currentIndex.clamp(0, _tracks.length - 1);
    _repeatMode = repeatMode;
    _notify();
  }

  /// Inserts [track] immediately after the currently playing item ("Play Next").
  void playNext(PlaybackTrack track) {
    if (_tracks.isEmpty || _currentIndex < 0) {
      _tracks.add(track);
      _currentIndex = 0;
    } else {
      _tracks.insert(_currentIndex + 1, track);
    }
    _notify();
  }

  /// Appends [track] to the end of the active queue.
  void addToQueue(PlaybackTrack track) {
    _tracks.add(track);
    if (_currentIndex < 0) _currentIndex = 0;
    _notify();
  }

  /// Reorders an item using post-removal destination index (Flutter 3.41+ onReorderItem)
  /// while keeping [currentIndex] pinned to the currently playing track.
  void reorder(int oldIndex, int newIndex) {
    if (oldIndex < 0 || oldIndex >= _tracks.length) return;
    if (newIndex < 0 || newIndex >= _tracks.length || oldIndex == newIndex) return;

    final moved = _tracks.removeAt(oldIndex);
    _tracks.insert(newIndex, moved);

    if (_currentIndex == oldIndex) {
      _currentIndex = newIndex;
    } else if (oldIndex < _currentIndex && newIndex >= _currentIndex) {
      _currentIndex -= 1;
    } else if (oldIndex > _currentIndex && newIndex <= _currentIndex) {
      _currentIndex += 1;
    }
    _notify();
  }

  /// Removes item at [index]. Returns true if the currently playing track was removed.
  bool removeAt(int index) {
    if (index < 0 || index >= _tracks.length) return false;
    final removedCurrent = index == _currentIndex;
    _tracks.removeAt(index);

    if (_tracks.isEmpty) {
      _currentIndex = -1;
    } else if (index < _currentIndex) {
      _currentIndex -= 1;
    } else if (_currentIndex >= _tracks.length) {
      _currentIndex = _tracks.length - 1;
    }
    _notify();
    return removedCurrent;
  }

  bool jumpTo(int index) {
    if (index < 0 || index >= _tracks.length) return false;
    _currentIndex = index;
    _notify();
    return true;
  }

  bool advanceNext() {
    if (_tracks.isEmpty) return false;
    if (_currentIndex < _tracks.length - 1) {
      _currentIndex++;
      _notify();
      return true;
    }
    if (_repeatMode == PlaybackRepeatMode.all) {
      _currentIndex = 0;
      _notify();
      return true;
    }
    return false;
  }

  bool stepPrevious() {
    if (_tracks.isEmpty) return false;
    if (_currentIndex > 0) {
      _currentIndex--;
      _notify();
      return true;
    }
    if (_repeatMode == PlaybackRepeatMode.all) {
      _currentIndex = _tracks.length - 1;
      _notify();
      return true;
    }
    return false;
  }

  void cycleRepeatMode() {
    switch (_repeatMode) {
      case PlaybackRepeatMode.off:
        _repeatMode = PlaybackRepeatMode.all;
      case PlaybackRepeatMode.all:
        _repeatMode = PlaybackRepeatMode.one;
      case PlaybackRepeatMode.one:
        _repeatMode = PlaybackRepeatMode.off;
    }
    _notify();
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
