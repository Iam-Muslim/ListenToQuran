import 'package:just_audio/just_audio.dart';
import 'audio_source_factory.dart';

ResolvedAudioSource buildSource({
  required String streamUrl,
  String? completedLocalPath,
}) {
  if (completedLocalPath != null && completedLocalPath.isNotEmpty) {
    return ResolvedAudioSource(
      source: AudioSource.file(completedLocalPath),
      isOfflineFile: true,
    );
  }

  return ResolvedAudioSource(
    source: AudioSource.uri(Uri.parse(streamUrl)),
    isOfflineFile: false,
  );
}
