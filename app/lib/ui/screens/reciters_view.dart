import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import '../../app/app_services.dart';
import '../../core/models.dart';
import '../../core/search_utils.dart';
import '../player/now_playing_screen.dart';
import '../theme.dart';
import '../widgets/pill_search_field.dart';
import '../widgets/reciter_card.dart';
import '../widgets/skeleton_loaders.dart';

class RecitersView extends StatefulWidget {
  final ValueChanged<Reciter> onSelectReciter;
  final VoidCallback onOpenSettings;

  const RecitersView({
    super.key,
    required this.onSelectReciter,
    required this.onOpenSettings,
  });

  @override
  State<RecitersView> createState() => _RecitersViewState();
}

class _RecitersViewState extends State<RecitersView> {
  Future<ApiResult<List<Reciter>>>? _future;
  AppLang? _loadedLang;
  String _query = '';
  Listenable? _mergedListenable;
  List<String> _sessionFavoriteOrder = const [];
  ValueNotifier<int>? _catalogNotifier;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    if (_mergedListenable == null) {
      _sessionFavoriteOrder = List<String>.from(services.storage.favoriteReciterSlugs);
      _mergedListenable = Listenable.merge([
        services.audio,
        services.storage,
        services.downloads,
      ]);
    }
    final nextCatalog = services.api.catalogVersionListenable;
    if (!identical(_catalogNotifier, nextCatalog)) {
      _catalogNotifier?.removeListener(_reload);
      _catalogNotifier = nextCatalog;
      _catalogNotifier!.addListener(_reload);
    }
    final lang = services.storage.lang;
    if (_future == null || _loadedLang != lang) {
      _loadedLang = lang;
      _future = services.api.fetchReciters(lang: lang);
    }
  }

  @override
  void dispose() {
    _catalogNotifier?.removeListener(_reload);
    super.dispose();
  }

  void _reload() {
    if (!mounted) return;
    final services = ServicesScope.of(context);
    final lang = services.storage.lang;
    setState(() {
      _loadedLang = lang;
      _future = services.api.fetchReciters(lang: lang, forceRefresh: true);
    });
  }

  Future<void> _toggleReciterPlayback(Reciter reciter) async {
    final services = ServicesScope.of(context);
    final audio = services.audio;

    if (audio.currentTrack?.reciterSlug == reciter.slug && audio.isPlaying) {
      await audio.pause();
      return;
    }

    try {
      final res = await services.api.fetchReciterSurahs(
        reciter.slug,
        lang: services.storage.lang,
      );
      if (res.data.isEmpty) return;
      final tracks = res.data
          .map((s) => PlaybackTrack.fromReciterAndSurah(reciter, s))
          .toList(growable: false);
      int startIndex = 0;
      for (final recent in services.storage.recentTracks) {
        if (recent.reciterSlug == reciter.slug) {
          final idx = tracks.indexWhere((t) => t.surahNumber == recent.surahNumber);
          if (idx >= 0) startIndex = idx;
          break;
        }
      }
      unawaited(audio.playQueue(
        tracks,
        startIndex: startIndex,
        resumeSavedPosition: true,
      ));
      if (mounted) NowPlayingSheet.open(context);
    } catch (_) {
      widget.onSelectReciter(reciter);
    }
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final audio = services.audio;
    final storage = services.storage;
    final downloads = services.downloads;
    final lang = storage.lang;
    final isAr = lang == AppLang.ar;
    final scheme = Theme.of(context).colorScheme;
    final isWide = MediaQuery.sizeOf(context).width >= 820;

    return FutureBuilder<ApiResult<List<Reciter>>>(
      future: _future,
      builder: (context, snap) {
        if (snap.connectionState == ConnectionState.waiting) {
          return const RecitersSkeletonGrid();
        }
        if (snap.hasError) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.wifi_off_rounded, size: 40, color: scheme.onSurfaceVariant),
                  const SizedBox(height: 12),
                  Text(
                    isAr ? 'تعذر تحميل القراء' : 'Could not load reciters',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 14),
                  FilledButton(
                    onPressed: _reload,
                    child: Text(isAr ? 'إعادة المحاولة' : 'Try again'),
                  ),
                ],
              ),
            ),
          );
        }

        final result = snap.data!;
        AppTheme.registerReciterOrder(
          result.data.map((r) => r.slug).toList(growable: false),
        );
        final matched = result.data
            .where((r) => SearchUtils.matchesReciter(query: _query, reciter: r))
            .toList(growable: false);

        return ListenableBuilder(
          listenable: _mergedListenable!,
          builder: (context, _) {
            final filtered = SearchUtils.sortRecitersByFavorite(
              matched,
              _sessionFavoriteOrder,
            );
            final bottomPad = audio.currentTrack != null ? 168.0 : 104.0;

            return Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 1200),
                child: RefreshIndicator(
                  onRefresh: () async {
                    _sessionFavoriteOrder =
                        List<String>.from(storage.favoriteReciterSlugs);
                    _reload();
                    await _future;
                  },
                  child: CustomScrollView(
                    scrollCacheExtent: const ScrollCacheExtent.pixels(600),
                    keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                    slivers: [
                      if (_query.isEmpty)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(20, 16, 20, 14),
                            child: PureAudioBanner(isAr: isAr),
                          ),
                        ),
                      if (result.isFromOfflineCache)
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: EdgeInsets.fromLTRB(
                              20,
                              _query.isEmpty ? 0 : 16,
                              20,
                              12,
                            ),
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 10,
                              ),
                              decoration: BoxDecoration(
                                color: scheme.surfaceContainer,
                                borderRadius: BorderRadius.circular(14),
                              ),
                              child: Row(
                                children: [
                                  Icon(
                                    Icons.cloud_off_rounded,
                                    size: 18,
                                    color: scheme.onSurfaceVariant,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      isAr ? 'وضع عدم الاتصال' : 'Offline mode',
                                      style: Theme.of(context).textTheme.bodySmall,
                                    ),
                                  ),
                                  TextButton(
                                    onPressed: _reload,
                                    child: Text(isAr ? 'تحديث' : 'Retry'),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      SliverToBoxAdapter(
                        child: Padding(
                          padding: EdgeInsets.fromLTRB(
                            20,
                            _query.isEmpty ? 0 : 16,
                            20,
                            20,
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Align(
                                  alignment: AlignmentDirectional.centerStart,
                                  child: ConstrainedBox(
                                    constraints: const BoxConstraints(maxWidth: 440),
                                    child: PillSearchField(
                                      hintText: isAr
                                          ? 'ابحث عن قارئ...'
                                          : 'Search reciters...',
                                      onChanged: (v) => setState(
                                        () => _query = v.trim().toLowerCase(),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                              if (!isWide) ...[
                                const SizedBox(width: 10),
                                Material(
                                  color: scheme.surfaceContainer,
                                  shape: const CircleBorder(),
                                  child: IconButton(
                                    tooltip: isAr ? 'الإعدادات' : 'Settings',
                                    icon: const Icon(Icons.tune_rounded, size: 20),
                                    onPressed: widget.onOpenSettings,
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      if (filtered.isEmpty)
                        SliverFillRemaining(
                          hasScrollBody: false,
                          child: Center(
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.search_off_rounded,
                                  size: 40,
                                  color: scheme.onSurfaceVariant,
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  isAr ? 'لا توجد نتائج' : 'No reciters found',
                                  style: Theme.of(context).textTheme.bodyMedium,
                                ),
                              ],
                            ),
                          ),
                        )
                      else
                        SliverPadding(
                          padding: EdgeInsets.fromLTRB(20, 0, 20, bottomPad),
                          sliver: SliverLayoutBuilder(
                            builder: (context, constraints) {
                              final w = constraints.crossAxisExtent;
                              final cols = w >= 1080
                                  ? 5
                                  : w >= 820
                                      ? 4
                                      : w >= 560
                                          ? 3
                                          : 2;

                              return SliverGrid(
                                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                                  crossAxisCount: cols,
                                  mainAxisSpacing: 24,
                                  crossAxisSpacing: 16,
                                  childAspectRatio: 0.78,
                                ),
                                delegate: SliverChildBuilderDelegate(
                                  (context, i) {
                                    final r = filtered[i];
                                    final isThisPlaying =
                                        audio.currentTrack?.reciterSlug == r.slug &&
                                            audio.isPlaying;
                                    return ReciterPosterCard(
                                      reciter: r,
                                      lang: lang,
                                      isPlaying: isThisPlaying,
                                      isFavorite: storage.isFavoriteReciter(r.slug),
                                      isAllDownloaded: r.surahTotal > 0 &&
                                          downloads.downloadedCountForReciter(r.slug) >=
                                              r.surahTotal,
                                      onOpen: () => widget.onSelectReciter(r),
                                      onQuickPlay: () =>
                                          unawaited(_toggleReciterPlayback(r)),
                                      onToggleFavorite: () =>
                                          unawaited(storage.toggleFavoriteReciter(r.slug)),
                                    );
                                  },
                                  childCount: filtered.length,
                                  addAutomaticKeepAlives: false,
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

