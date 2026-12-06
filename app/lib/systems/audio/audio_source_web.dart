import 'package:just_audio/just_audio.dart';
import 'audio_source_factory.dart';

ResolvedAudioSource buildSource({
  required String streamUrl,
  String? completedLocalPath,
}) {
  return ResolvedAudioSource(
    source: AudioSource.uri(Uri.parse(streamUrl)),
    isOfflineFile: false,
  );
}
