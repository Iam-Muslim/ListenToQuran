import 'package:just_audio/just_audio.dart';
import 'audio_source_web.dart'
    if (dart.library.io) 'audio_source_io.dart' as impl;

class ResolvedAudioSource {
  final AudioSource source;
  final bool isOfflineFile;

  const ResolvedAudioSource({
    required this.source,
    required this.isOfflineFile,
  });
}

ResolvedAudioSource buildPlatformAudioSource({
  required String streamUrl,
  String? completedLocalPath,
}) =>
    impl.buildSource(
      streamUrl: streamUrl,
      completedLocalPath: completedLocalPath,
    );
