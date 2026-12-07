import 'dart:async';
import 'package:flutter/widgets.dart';
import '../systems/data/api_system.dart';
import '../systems/audio/audio_system.dart';
import '../systems/data/download_system.dart';
import '../systems/platform/diagnostics.dart';
import '../systems/storage/file_store.dart';
import '../systems/audio/media_session_bridge.dart';
import '../systems/audio/redirect_resolver.dart';
import '../systems/data/playlist_system.dart';
import '../systems/audio/queue_system.dart';
import '../systems/storage/storage_system.dart';
import '../systems/storage/stream_cache_proxy.dart';
import '../systems/data/timing_system.dart';

/// Composition Root: wires all isolated systems together via contracts.
class AppServices {
  final LogSystem log;
  final ApiSystem api;
  final QueueSystem queue;
  final AudioSystem audio;
  final PlaylistSystem playlists;
  final StorageSystem storage;
  final DownloadSystem downloads;
  MediaSessionBridge? mediaSession;
  final StreamCacheProxy streamProxy;
  final AudioRedirectResolver redirectResolver;
  final TimingSystem timing;

  AppServices({
    required this.log,
    required this.api,
    required this.queue,
    required this.audio,
    required this.playlists,
    required this.storage,
    required this.downloads,
    required this.mediaSession,
    required this.streamProxy,
    required this.redirectResolver,
    required this.timing,
  });

  static Future<AppServices> create() async {
    final log = LogSystem();
    ErrorGuard.install(log);

    final storage = await StorageSystem.init();
    final store = createFileStore();

    final api = ApiSystem(
      readDisk: storage.readCachedJson,
      writeDisk: storage.writeCachedJson,
      clearDiskCache: storage.clearCachedApiJson,
      log: log,
    );

    final timing = TimingSystem(
      readDisk: store.readTimingJson,
      writeDisk: store.writeTimingJson,
      deletePrefix: store.deleteTimingPrefix,
      log: log,
    );

    final playlists = PlaylistSystem(
      readJson: storage.readPlaylistsJson,
      writeJson: storage.writePlaylistsJson,
    )..init();

    final downloads = DownloadSystem(
      store: store,
      readWifiOnly: () => storage.wifiOnlyDownloads,
      readLosslessAudio: () => storage.losslessAudio,
      readPendingBatch: storage.readPendingBatch,
      writePendingBatch: storage.writePendingBatch,
      prefetchTiming: timing.prefetchForTrack,
      deleteReciterTimings: timing.deleteReciterTimings,
      log: log,
    );

    final streamProxy = createStreamCacheProxy();
    final redirectResolver = createAudioRedirectResolver();

    final queue = QueueSystem();
    final audio = AudioSystem(
      queueSystem: queue,
      resolveCompletedPath: store.getCompletedPath,
      resolveCachedStreamPath: store.getCachedStreamPath,
      scheduleBackgroundCache: (key, url) =>
          streamProxy.cacheInBackground(saveKey: key, upstreamUrl: url),
      cancelBackgroundCache: streamProxy.cancelBackgroundCache,
      evictCorruptLocal: downloads.deleteDownload,
      savePosition: storage.savePositionMs,
      readPosition: storage.readPositionMs,
      saveSession: storage.saveSession,
      readSession: storage.readSession,
      recordRecent: storage.recordRecentTrack,
      prefetchTiming: timing.prefetchForTrack,
      readLosslessAudio: () => storage.losslessAudio,
      resolveStreamUrl: redirectResolver.resolve,
      invalidateStreamUrl: redirectResolver.invalidate,
      log: log,
    );
    // Synchronous session restore so the bottom PlayerBar is ready on Frame 1.
    audio.restoreLastSessionSync();

    final services = AppServices(
      log: log,
      api: api,
      queue: queue,
      audio: audio,
      playlists: playlists,
      storage: storage,
      downloads: downloads,
      mediaSession: null,
      streamProxy: streamProxy,
      redirectResolver: redirectResolver,
      timing: timing,
    );

    var lastNotifLang = storage.lang;
    storage.addListener(() {
      if (storage.lang != lastNotifLang) {
        lastNotifLang = storage.lang;
        services.mediaSession?.refreshMetadata();
      }
    });

    // Defer disk scans, background cache init, audio session, artwork copy, and OS media service
    // so Flutter paints Frame 1 immediately with zero startup stall.
    unawaited(
      Future.wait<void>([
        downloads.init(),
        () async {
          await streamProxy.start(
            cacheDirPath: await store.getStreamCacheDirPath(),
            onCacheCommitted: () async {
              await store.evictStreamCacheToLimit(storage.streamCacheLimitBytes);
            },
          );
        }(),
        audio.initHardware(),
        () async {
          final artUri = await store.ensureArtworkFileUri();
          services.mediaSession = await MediaSessionBridge.attach(
            audio: audio,
            readLang: () => storage.lang,
            readRecent: () => storage.recentTracks,
            artUri: artUri,
            log: log,
          );
        }(),
        store.evictStreamCacheToLimit(storage.streamCacheLimitBytes).then((_) {}),
        api.syncCatalogVersion().then((_) {}),
        audio.warmCurrentTrackRedirect(),
      ]),
    );

    return services;
  }

  void dispose() {
    mediaSession?.detach();
    redirectResolver.dispose();
    unawaited(streamProxy.dispose());
    timing.dispose();
    api.dispose();
    audio.dispose();
    queue.dispose();
    playlists.dispose();
    downloads.dispose();
    storage.dispose();
  }
}

class ServicesScope extends InheritedWidget {
  final AppServices services;

  const ServicesScope({
    super.key,
    required this.services,
    required super.child,
  });

  static AppServices of(BuildContext context) {
    final scope = context.dependOnInheritedWidgetOfExactType<ServicesScope>();
    assert(scope != null, 'ServicesScope not found in widget tree');
    return scope!.services;
  }

  @override
  bool updateShouldNotify(ServicesScope oldWidget) => services != oldWidget.services;
}
