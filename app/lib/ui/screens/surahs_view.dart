import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/search_utils.dart';
import '../player/now_playing_screen.dart';
import '../theme.dart';
import '../widgets/pill_search_field.dart';
import '../sheets/playlist_picker.dart';
import '../widgets/skeleton_loaders.dart';
import '../widgets/surah_badge.dart';

enum _SurahFilter { all, downloaded }

class SurahsView extends StatefulWidget {
  final Reciter reciter;
  final VoidCallback onBack;

  const SurahsView({
    super.key,
    required this.reciter,
    required this.onBack,
  });

  @override
  State<SurahsView> createState() => _SurahsViewState();
}

class _SurahsViewState extends State<SurahsView> {
  Future<ApiResult<List<SurahAudio>>>? _future;
  AppLang? _loadedLang;
  String _query = '';
  _SurahFilter _filter = _SurahFilter.all;
  Listenable? _mergedListenable;
  List<SurahAudio>? _lastAllSource;
  List<PlaybackTrack> _cachedAllTracks = const [];

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    _mergedListenable ??=
        Listenable.merge([services.storage, services.audio, services.downloads]);
    _ensureLoaded();
  }

  @override
  void didUpdateWidget(covariant SurahsView oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.reciter.slug != widget.reciter.slug) {
      _future = null;
      _ensureLoaded();
    }
  }

  void _ensureLoaded({bool force = false}) {
    final services = ServicesScope.of(context);
    final lang = services.storage.lang;
    if (force || _future == null || _loadedLang != lang) {
      _loadedLang = lang;
      final future = services.api.fetchReciterSurahs(
        widget.reciter.slug,
        lang: lang,
        forceRefresh: force,
      );
      _future = future;
      unawaited(
        future.then((res) {
          if (mounted && _future == future) {
            _warmFirstSurahRedirect(services, res.data);
          }
        }).catchError((_) {}),
      );
    }
  }

  void _warmFirstSurahRedirect(AppServices services, List<SurahAudio> surahs) {
    if (kIsWeb || defaultTargetPlatform == TargetPlatform.iOS || surahs.isEmpty) return;
    final first = surahs.first;
    final track = PlaybackTrack.fromReciterAndSurah(widget.reciter, first);
    if (services.downloads.isDownloaded(track.saveKey)) return;
    final url = track.resolveAudioUrl(
      useFallback: false,
      iosNativeOnly: false,
    );
    unawaited(services.redirectResolver.resolve(url).catchError((_) => url));
  }

  void _openSurahActions(BuildContext context, PlaybackTrack track) {
    final services = ServicesScope.of(context);
    final storage = services.storage;
    final audio = services.audio;
    final downloads = services.downloads;
    final l10n = AppStrings(storage.lang);
    final isDownloaded = downloads.isDownloaded(track.saveKey);
    final scheme = Theme.of(context).colorScheme;

    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(ctx).height * 0.60,
        ),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: SurahBadge(number: track.surahNumber, isActive: true),
                title: Text(
                  track.title(storage.lang),
                  style: Theme.of(ctx).textTheme.titleMedium,
                ),
                subtitle: Text(
                  track.subtitle(storage.lang),
                  style: Theme.of(ctx).textTheme.bodySmall,
                ),
              ),
              const Divider(height: 12),
              if (downloads.supportsOfflineStorage)
                ListTile(
                  leading: Icon(
                    isDownloaded
                        ? Icons.delete_outline_rounded
                        : Icons.download_rounded,
                    color: isDownloaded ? scheme.error : scheme.onSurface,
                  ),
                  title: Text(
                    isDownloaded
                        ? (l10n.isAr ? 'حذف النسخة المحلية' : 'Remove Download')
                        : (l10n.isAr ? 'تحميل للاستماع بدون إنترنت' : 'Download Offline'),
                  ),
                  onTap: () {
                    Navigator.pop(ctx);
                    if (isDownloaded) {
                      downloads.deleteDownload(track.saveKey);
                    } else {
                      downloads.downloadTrack(track);
                    }
                  },
                ),
              ListTile(
                leading: const Icon(Icons.playlist_play_rounded),
                title: Text(l10n.playNext),
                onTap: () {
                  Navigator.pop(ctx);
                  audio.playNext(track);
                },
              ),
              ListTile(
                leading: const Icon(Icons.queue_music_rounded),
                title: Text(l10n.addToQueue),
                onTap: () {
                  Navigator.pop(ctx);
                  audio.addToQueue(track);
                },
              ),
              ListTile(
                leading: const Icon(Icons.bookmarks_outlined),
                title: Text(l10n.addToPlaylist),
                onTap: () {
                  Navigator.pop(ctx);
                  showAddToPlaylistSheet(context, track);
                },
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final storage = services.storage;
    final audio = services.audio;
    final downloads = services.downloads;
    final lang = storage.lang;
    final l10n = AppStrings(lang);
    final scheme = Theme.of(context).colorScheme;
    final (topColor, bottomColor) = AppTheme.paletteForSlug(widget.reciter.slug);

    return FutureBuilder<ApiResult<List<SurahAudio>>>(
      future: _future,
      builder: (context, snap) {
        final all = snap.data?.data ?? const <SurahAudio>[];
        if (!identical(all, _lastAllSource)) {
          _lastAllSource = all;
          _cachedAllTracks = all
              .map((s) => PlaybackTrack.fromReciterAndSurah(widget.reciter, s))
              .toList(growable: false);
        }
        final allTracks = _cachedAllTracks;

        return ListenableBuilder(
          listenable: _mergedListenable!,
          builder: (context, _) {
            final batch = downloads.batchProgress;
            final isBatchForThis =
                batch != null && batch.reciterSlug == widget.reciter.slug;
            final reciterDownloadedCount =
                downloads.downloadedCountForReciter(widget.reciter.slug);
            final bottomPad = audio.currentTrack != null ? 168.0 : 104.0;

            final bool noFilter =
                _filter == _SurahFilter.all && _query.isEmpty;
            final List<SurahAudio> filtered;
            final List<PlaybackTrack> tracks;
            if (noFilter) {
              filtered = all;
              tracks = allTracks;
            } else {
              final fSurahs = <SurahAudio>[];
              final fTracks = <PlaybackTrack>[];
              for (int idx = 0; idx < all.length; idx++) {
                final s = all[idx];
                final t = allTracks[idx];
                if (_filter == _SurahFilter.downloaded &&
                    !downloads.isDownloaded(t.saveKey)) {
                  continue;
                }
                if (SearchUtils.matchesSurah(
                  query: _query,
                  number: s.number,
                  nameEn: s.nameEn,
                  nameAr: s.nameAr,
                )) {
                  fSurahs.add(s);
                  fTracks.add(t);
                }
              }
              filtered = fSurahs;
              tracks = fTracks;
            }

            return Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 880),
                child: RefreshIndicator(
                  onRefresh: () async {
                    setState(() => _ensureLoaded(force: true));
                    await _future;
                  },
                  child: CustomScrollView(
                    scrollCacheExtent: const ScrollCacheExtent.pixels(600),
                    keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                    slivers: [
                      // Atmospheric Hero Banner
                      SliverToBoxAdapter(
                        child: RepaintBoundary(
                          child: Container(
                          margin: const EdgeInsets.fromLTRB(16, 12, 16, 16),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(24),
                            gradient: LinearGradient(
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                              colors: [topColor, bottomColor],
                            ),
                            // Zero Gaussian shadow blur on scrolling hero banner.
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: Stack(
                            children: [
                              Padding(
                                padding: const EdgeInsets.fromLTRB(18, 16, 18, 20),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        Material(
                                          color: Colors.white.withValues(alpha: 0.14),
                                          shape: const CircleBorder(),
                                          child: IconButton(
                                            onPressed: widget.onBack,
                                            icon: const Icon(
                                              Icons.arrow_back_rounded,
                                              color: Colors.white,
                                              size: 20,
                                            ),
                                          ),
                                        ),
                                        const Spacer(),
                                        Material(
                                          color: Colors.white.withValues(alpha: 0.14),
                                          shape: const CircleBorder(),
                                          child: IconButton(
                                            tooltip: l10n.isAr ? 'مفضل' : 'Favorite',
                                            onPressed: () => storage.toggleFavoriteReciter(
                                              widget.reciter.slug,
                                            ),
                                            icon: Icon(
                                              storage.isFavoriteReciter(
                                                      widget.reciter.slug)
                                                  ? Icons.favorite_rounded
                                                  : Icons.favorite_border_rounded,
                                              color: storage.isFavoriteReciter(
                                                      widget.reciter.slug)
                                                  ? const Color(0xFFFF6B7A)
                                                  : Colors.white,
                                              size: 20,
                                            ),
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        if (downloads.supportsOfflineStorage &&
                                            reciterDownloadedCount > 0 &&
                                            !isBatchForThis) ...[
                                          Material(
                                            color: Colors.white.withValues(alpha: 0.14),
                                            shape: const CircleBorder(),
                                            child: IconButton(
                                              tooltip: l10n.isAr
                                                  ? 'حذف تحميلات القارئ'
                                                  : 'Remove Reciter Downloads',
                                              onPressed: () async {
                                                final confirmed = await showDialog<bool>(
                                                  context: context,
                                                  builder: (ctx) => AlertDialog(
                                                    title: Text(
                                                      l10n.isAr
                                                          ? 'حذف تحميلات القارئ؟'
                                                          : 'Remove Reciter Downloads?',
                                                    ),
                                                    content: Text(
                                                      l10n.isAr
                                                          ? 'سيتم حذف $reciterDownloadedCount سورة محمّلة للقارئ ${widget.reciter.displayName(lang)} من جهازك.'
                                                          : 'This will remove $reciterDownloadedCount downloaded surahs for ${widget.reciter.displayName(lang)} from your device.',
                                                    ),
                                                    actions: [
                                                      TextButton(
                                                        onPressed: () =>
                                                            Navigator.pop(ctx, false),
                                                        child: Text(
                                                          l10n.isAr ? 'إلغاء' : 'Cancel',
                                                        ),
                                                      ),
                                                      FilledButton(
                                                        onPressed: () =>
                                                            Navigator.pop(ctx, true),
                                                        child: Text(
                                                          l10n.isAr ? 'حذف' : 'Remove',
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                );
                                                if (confirmed == true) {
                                                  final removed = await downloads
                                                      .deleteReciterDownloads(
                                                    widget.reciter.slug,
                                                  );
                                                  if (context.mounted && removed > 0) {
                                                    ScaffoldMessenger.of(context)
                                                        .showSnackBar(
                                                      SnackBar(
                                                        duration: const Duration(
                                                          seconds: 2,
                                                        ),
                                                        content: Text(
                                                          l10n.isAr
                                                              ? 'تم حذف $removed سورة محمّلة'
                                                              : 'Removed $removed downloaded surahs',
                                                        ),
                                                      ),
                                                    );
                                                  }
                                                }
                                              },
                                              icon: const Icon(
                                                Icons.delete_outline_rounded,
                                                color: Colors.white,
                                                size: 20,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                        ],
                                        if (downloads.supportsOfflineStorage &&
                                            allTracks.isNotEmpty)
                                          Material(
                                            color: Colors.white.withValues(alpha: 0.14),
                                            shape: const CircleBorder(),
                                            child: IconButton(
                                              tooltip: isBatchForThis
                                                  ? (l10n.isAr ? 'إلغاء' : 'Cancel')
                                                  : (l10n.isAr
                                                      ? 'تحميل الكل'
                                                      : 'Download All'),
                                              onPressed: isBatchForThis
                                                  ? downloads.cancelBatchDownload
                                                  : (batch == null
                                                      ? () => downloads.downloadReciterAll(
                                                            widget.reciter.slug,
                                                            allTracks,
                                                          )
                                                      : null),
                                              icon: Icon(
                                                isBatchForThis
                                                    ? Icons.close_rounded
                                                    : Icons.download_rounded,
                                                color: Colors.white,
                                                size: 20,
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 16),
                                    Row(
                                      children: [
                                        Flexible(
                                          child: Text(
                                            widget.reciter.displayName(lang),
                                            style: TextStyle(
                                              color: Colors.white,
                                              fontSize: 24,
                                              fontWeight: FontWeight.w700,
                                              letterSpacing: l10n.isAr ? 0 : -0.5,
                                              height: l10n.isAr ? 1.35 : 1.15,
                                            ),
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                        ),
                                        if (widget.reciter.surahTotal > 0 &&
                                            reciterDownloadedCount >=
                                                widget.reciter.surahTotal) ...[
                                          const SizedBox(width: 8),
                                          const Icon(
                                            Icons.offline_pin_rounded,
                                            size: 20,
                                            color: Color(0xFFE5C16C),
                                          ),
                                        ],
                                      ],
                                    ),
                                    const SizedBox(height: 4),
                                    Text(
                                      [
                                        if (widget.reciter.displayCountry(lang).isNotEmpty)
                                          widget.reciter.displayCountry(lang),
                                        '${widget.reciter.surahTotal} ${l10n.isAr ? 'سورة' : 'Surahs'}',
                                      ].join(' · '),
                                      style: TextStyle(
                                        color: Colors.white.withValues(alpha: 0.72),
                                        fontSize: 13,
                                      ),
                                    ),
                                    if (isBatchForThis) ...[
                                      const SizedBox(height: 12),
                                      Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              batch.pausedForWifi
                                                  ? (l10n.isAr
                                                      ? 'متوقف — بانتظار الواي فاي'
                                                      : 'Paused — waiting for Wi-Fi')
                                                  : (l10n.isAr
                                                      ? 'جاري التحميل...'
                                                      : 'Downloading...'),
                                              style: TextStyle(
                                                color: Colors.white.withValues(alpha: 0.85),
                                                fontSize: 12,
                                                fontWeight: FontWeight.w500,
                                              ),
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                          ),
                                          Text(
                                            '${batch.completed} / ${batch.total}',
                                            style: const TextStyle(
                                              color: Color(0xFFE5C16C),
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                              fontFeatures: [FontFeature.tabularFigures()],
                                            ),
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 6),
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(99),
                                        child: LinearProgressIndicator(
                                          value: batch.fraction,
                                          minHeight: 4,
                                          backgroundColor: Colors.white24,
                                          valueColor: const AlwaysStoppedAnimation<Color>(
                                            Color(0xFFE5C16C),
                                          ),
                                        ),
                                      ),
                                    ],
                                    const SizedBox(height: 16),
                                    if (allTracks.isNotEmpty)
                                      FilledButton.icon(
                                        style: FilledButton.styleFrom(
                                          backgroundColor: Colors.white,
                                          foregroundColor: const Color(0xFF0E1B16),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 22,
                                            vertical: 11,
                                          ),
                                        ),
                                        onPressed: () {
                                            int startIndex = 0;
                                            for (final recent in services.storage.recentTracks) {
                                              if (recent.reciterSlug == widget.reciter.slug) {
                                                final idx = allTracks.indexWhere(
                                                  (t) => t.surahNumber == recent.surahNumber,
                                                );
                                                if (idx >= 0) startIndex = idx;
                                                break;
                                              }
                                            }
                                            audio.playQueue(
                                              allTracks,
                                              startIndex: startIndex,
                                              resumeSavedPosition: true,
                                            );
                                            NowPlayingSheet.open(context);
                                          },
                                        icon: const Icon(
                                          Icons.play_arrow_rounded,
                                          size: 20,
                                        ),
                                        label: Text(
                                          l10n.isAr ? 'تشغيل الكل' : 'Play All',
                                          style: const TextStyle(
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        ),
                      ),
                      // Search + sleek pill filter bar
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              PillSearchField(
                                hintText:
                                    l10n.isAr ? 'ابحث عن سورة...' : 'Search surahs...',
                                onChanged: (v) =>
                                    setState(() => _query = v.trim().toLowerCase()),
                              ),
                              if (downloads.supportsOfflineStorage) ...[
                                const SizedBox(height: 12),
                                Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: [
                                    _FilterPill(
                                      label: l10n.isAr ? 'الكل' : 'All',
                                      selected: _filter == _SurahFilter.all,
                                      onTap: () =>
                                          setState(() => _filter = _SurahFilter.all),
                                    ),
                                    _FilterPill(
                                      label: l10n.isAr ? 'المحملة' : 'Downloaded',
                                      selected: _filter == _SurahFilter.downloaded,
                                      onTap: () => setState(
                                        () => _filter = _SurahFilter.downloaded,
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      if (snap.connectionState == ConnectionState.waiting)
                        const SliverFillRemaining(child: SurahsSkeletonList())
                      else if (snap.hasError)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: Center(
                            child: FilledButton(
                              onPressed: () =>
                                  setState(() => _ensureLoaded(force: true)),
                              child: Text(l10n.isAr ? 'إعادة المحاولة' : 'Try again'),
                            ),
                          ),
                        )
                      else if (filtered.isEmpty)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.auto_stories_outlined,
                                  size: 38,
                                  color: scheme.onSurfaceVariant,
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  l10n.isAr ? 'لا توجد سور مطابقة' : 'No matching surahs',
                                ),
                              ],
                            ),
                          ),
                        )
                      else
                        SliverPadding(
                          padding: EdgeInsets.fromLTRB(12, 0, 12, bottomPad),
                          sliver: SliverFixedExtentList.builder(
                            itemExtent: 74,
                            itemCount: filtered.length,
                            addAutomaticKeepAlives: false,
                            itemBuilder: (_, i) {
                              final s = filtered[i];
                              final track = tracks[i];
                              final isCurrent =
                                  audio.currentTrack?.saveKey == track.saveKey;
                              final isDownloaded = downloads.isDownloaded(track.saveKey);
                              final progress = downloads.progressFor(track.saveKey);

                              return DecoratedBox(
                                decoration: i < filtered.length - 1
                                    ? BoxDecoration(
                                        border: Border(
                                          bottom: BorderSide(
                                            color: scheme.outlineVariant.withValues(alpha: 0.35),
                                            width: 0.7,
                                          ),
                                        ),
                                      )
                                    : const BoxDecoration(),
                                child: Dismissible(
                                key: ValueKey('surah_swipe_${track.saveKey}'),
                                direction: downloads.supportsOfflineStorage
                                    ? DismissDirection.horizontal
                                    : DismissDirection.startToEnd,
                                confirmDismiss: (direction) async {
                                  final messenger = ScaffoldMessenger.of(context);
                                  if (direction == DismissDirection.startToEnd) {
                                    audio.playNext(track);
                                    messenger.showSnackBar(
                                      SnackBar(
                                        duration: const Duration(seconds: 2),
                                        content: Text(
                                          l10n.isAr
                                              ? 'سيتم تشغيل ${s.displayName(lang)} تالياً'
                                              : 'Playing ${s.displayName(lang)} next',
                                        ),
                                      ),
                                    );
                                  } else if (downloads.supportsOfflineStorage) {
                                    if (isDownloaded) {
                                      await downloads.deleteDownload(track.saveKey);
                                      messenger.showSnackBar(
                                        SnackBar(
                                          duration: const Duration(seconds: 2),
                                          content: Text(
                                            l10n.isAr
                                                ? 'تم حذف ${s.displayName(lang)}'
                                                : 'Removed ${s.displayName(lang)}',
                                          ),
                                        ),
                                      );
                                    } else {
                                      downloads.downloadTrack(track);
                                      messenger.showSnackBar(
                                        SnackBar(
                                          duration: const Duration(seconds: 2),
                                          content: Text(
                                            l10n.isAr
                                                ? 'جاري تحميل ${s.displayName(lang)}'
                                                : 'Downloading ${s.displayName(lang)}',
                                          ),
                                        ),
                                      );
                                    }
                                  }
                                  return false;
                                },
                                background: Container(
                                  alignment: AlignmentDirectional.centerStart,
                                  padding: const EdgeInsets.symmetric(horizontal: 20),
                                  decoration: BoxDecoration(
                                    color: scheme.primaryContainer,
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  child: Icon(
                                    Icons.playlist_play_rounded,
                                    color: scheme.primary,
                                  ),
                                ),
                                secondaryBackground: Container(
                                  alignment: AlignmentDirectional.centerEnd,
                                  padding: const EdgeInsets.symmetric(horizontal: 20),
                                  decoration: BoxDecoration(
                                    color: scheme.surfaceContainerHigh,
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  child: Icon(
                                    isDownloaded
                                        ? Icons.delete_outline_rounded
                                        : Icons.download_rounded,
                                    color: isDownloaded ? scheme.error : scheme.primary,
                                  ),
                                ),
                                child: Material(
                                  color: isCurrent
                                      ? scheme.primaryContainer
                                      : Colors.transparent,
                                  borderRadius: BorderRadius.circular(14),
                                  clipBehavior: isCurrent ? Clip.antiAlias : Clip.none,
                                  child: ListTile(
                                  contentPadding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 4,
                                  ),
                                  shape: RoundedRectangleBorder(
                                    borderRadius: BorderRadius.circular(14),
                                  ),
                                  onTap: () {
                                    if (isCurrent) {
                                      if (!audio.isPlaying) audio.play();
                                      NowPlayingSheet.open(context);
                                      return;
                                    }
                                    audio.playQueue(tracks, startIndex: i);
                                    NowPlayingSheet.open(context);
                                  },
                                  onLongPress: () => _openSurahActions(context, track),
                                  leading: SurahBadge(
                                    number: s.number,
                                    isActive: isCurrent,
                                    isPlaying: audio.isPlaying,
                                  ),
                                  title: Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          s.displayName(lang),
                                          style: Theme.of(context)
                                              .textTheme
                                              .titleSmall
                                              ?.copyWith(
                                                color: isCurrent ? scheme.primary : null,
                                              ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      if (isDownloaded) ...[
                                        const SizedBox(width: 5),
                                        Icon(
                                          Icons.offline_pin_rounded,
                                          size: 14,
                                          color: scheme.primary,
                                        ),
                                      ],
                                    ],
                                  ),
                                  subtitle: s.ayahs > 0
                                      ? Text(
                                          '${s.ayahs} ${l10n.isAr ? 'آية' : 'Ayahs'}',
                                          style: Theme.of(context).textTheme.bodySmall,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        )
                                      : null,
                                  trailing: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      if (!l10n.isAr && s.nameAr.trim().isNotEmpty)
                                        Padding(
                                          padding: const EdgeInsetsDirectional.only(end: 4),
                                          child: ConstrainedBox(
                                            constraints: const BoxConstraints(maxWidth: 108),
                                            child: Text(
                                              s.nameAr,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                              style: AppTheme.arabicCalligraphy(
                                                fontSize: 19,
                                                color: isCurrent
                                                    ? scheme.primary
                                                    : scheme.onSurface
                                                        .withValues(alpha: 0.84),
                                              ),
                                            ),
                                          ),
                                        ),
                                      if (progress != null)
                                        IconButton(
                                          icon: SizedBox(
                                            width: 18,
                                            height: 18,
                                            child: CircularProgressIndicator(
                                              value: progress > 0 ? progress : null,
                                              strokeWidth: 2,
                                            ),
                                          ),
                                          onPressed: () =>
                                              downloads.cancelTrack(track.saveKey),
                                        )
                                      else
                                        IconButton(
                                          icon: Icon(
                                            Icons.more_horiz_rounded,
                                            size: 20,
                                            color: scheme.onSurfaceVariant,
                                          ),
                                          onPressed: () =>
                                              _openSurahActions(context, track),
                                        ),
                                    ],
                                  ),
                                ),
                              ),
                              ),
                              );
                            },
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            );
          },
        );
      },
    );
  }
}

class _FilterPill extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FilterPill({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Material(
      color: selected ? scheme.onSurface : scheme.surfaceContainer,
      borderRadius: BorderRadius.circular(999),
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 7),
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w600,
              color: selected ? scheme.surface : scheme.onSurfaceVariant,
            ),
          ),
        ),
      ),
    );
  }
}
