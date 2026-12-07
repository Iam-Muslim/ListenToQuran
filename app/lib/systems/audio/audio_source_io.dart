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

  // Strictly 1x native direct streaming (ExoPlayer / AVPlayer / libmpv)
  // with instant HTTP 206 Range seeking and zero loopback proxy overhead.
  return ResolvedAudioSource(
    source: AudioSource.uri(Uri.parse(streamUrl)),
    isOfflineFile: false,
  );
}
