import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/search_utils.dart';
import '../../systems/data/api_system.dart';
import '../player/now_playing_screen.dart';
import '../theme.dart';
import '../widgets/pill_search_field.dart';
import '../widgets/reciter_search_list.dart';
import '../widgets/skeleton_loaders.dart';

class BySurahView extends StatefulWidget {
  const BySurahView({super.key});

  @override
  State<BySurahView> createState() => _BySurahViewState();
}

class _BySurahViewState extends State<BySurahView> {
  Future<(List<SurahInfo>, Map<int, List<Reciter>>)>? _future;
  AppLang? _loadedLang;
  String _query = '';
  ValueNotifier<int>? _catalogNotifier;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    final nextCatalog = services.api.catalogVersionListenable;
    if (!identical(_catalogNotifier, nextCatalog)) {
      _catalogNotifier?.removeListener(_onCatalogUpdated);
      _catalogNotifier = nextCatalog;
      _catalogNotifier!.addListener(_onCatalogUpdated);
    }
    final lang = services.storage.lang;
    if (_future == null || _loadedLang != lang) {
      _loadedLang = lang;
      _future = _loadBoth(services, lang);
    }
  }

  @override
  void dispose() {
    _catalogNotifier?.removeListener(_onCatalogUpdated);
    super.dispose();
  }

  void _onCatalogUpdated() {
    if (!mounted) return;
    final services = ServicesScope.of(context);
    final lang = services.storage.lang;
    setState(() {
      _loadedLang = lang;
      _future = _loadBoth(services, lang);
    });
  }

  Future<(List<SurahInfo>, Map<int, List<Reciter>>)> _loadBoth(
    AppServices services,
    AppLang lang,
  ) async {
    final results = await Future.wait([
      services.api.fetchAllSuwar(),
      services.api.fetchReciters(lang: lang),
    ]);
    final suwar = (results[0] as ApiResult<List<SurahInfo>>).data;
    final reciters = (results[1] as ApiResult<List<Reciter>>).data;
    final bySurah = <int, List<Reciter>>{};
    for (final s in suwar) {
      bySurah[s.number] = reciters
          .where((r) => r.hasSurah(s.number))
          .toList(growable: false);
    }
    return (suwar, bySurah);
  }

  void _openReciterPicker(
    BuildContext context,
    SurahInfo surah,
    List<SurahInfo> allSuwar,
    List<Reciter> availableReciters,
    AppLang lang,
  ) {
    final services = ServicesScope.of(context);
    final isAr = lang == AppLang.ar;
    final scheme = Theme.of(context).colorScheme;
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) {
        return ListenableBuilder(
          listenable: Listenable.merge([services.downloads, services.storage]),
          builder: (_, __) {

                return Padding(
                  padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
                  child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxHeight: MediaQuery.sizeOf(ctx).height * 0.60,
                  ),
                  child: SafeArea(
                    top: false,
                    bottom: false,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Padding(
                          padding: const EdgeInsets.fromLTRB(22, 0, 22, 12),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      surah.displayName(lang),
                                      style: Theme.of(ctx).textTheme.titleLarge,
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      isAr
                                          ? '${availableReciters.length} قارئ متاح'
                                          : '${availableReciters.length} reciters available',
                                      style: Theme.of(ctx).textTheme.bodySmall,
                                    ),
                                  ],
                                ),
                              ),
                              if (!isAr && surah.nameAr.trim().isNotEmpty)
                                Text(
                                  surah.nameAr,
                                  style: AppTheme.arabicCalligraphy(
                                    fontSize: 22,
                                    color: scheme.primary,
                                  ),
                                ),
                            ],
                          ),
                        ),
                        Flexible(
                          child: ReciterSearchList(
                            reciters: availableReciters,
                            favoriteSlugs: services.storage.favoriteReciterSlugs,
                            isAr: isAr,
                            searchPadding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                            listPadding: const EdgeInsets.symmetric(vertical: 8),
                            showDividerBetweenItems: true,
                            itemBuilder: (_, r, isFav) {
                                final track = PlaybackTrack.fromSurahAndReciter(
                                  surah,
                                  r,
                                  baseUrl: ApiSystem.baseUrl,
                                );
                                final isDownloaded =
                                    services.downloads.isDownloaded(track.saveKey);
                                final progress =
                                    services.downloads.progressFor(track.saveKey);
                                final isDownloading = progress != null;

                                return ListTile(
                                  contentPadding:
                                      const EdgeInsets.symmetric(horizontal: 22),
                                  leading: Icon(
                                    Icons.play_arrow_rounded,
                                    color: scheme.primary,
                                    size: 24,
                                  ),
                                  title: Row(
                                    children: [
                                      Flexible(
                                        child: Text(
                                          r.displayName(lang),
                                          style: Theme.of(ctx).textTheme.titleSmall,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                      if (isFav) ...[
                                        const SizedBox(width: 6),
                                        const Icon(
                                          Icons.favorite_rounded,
                                          size: 14,
                                          color: Color(0xFFFF6B7A),
                                        ),
                                      ],
                                    ],
                                  ),
                                  trailing: services.downloads.supportsOfflineStorage
                                      ? IconButton(
                                          tooltip: isDownloading
                                              ? (isAr ? 'إلغاء التحميل' : 'Cancel Download')
                                              : isDownloaded
                                                  ? (isAr ? 'محمّلة' : 'Downloaded')
                                                  : (isAr ? 'تحميل' : 'Download'),
                                          icon: isDownloading
                                              ? SizedBox(
                                                  width: 19,
                                                  height: 19,
                                                  child: CircularProgressIndicator(
                                                    value: progress > 0 ? progress : null,
                                                    strokeWidth: 2,
                                                  ),
                                                )
                                              : Icon(
                                                  isDownloaded
                                                      ? Icons.check_circle_rounded
                                                      : Icons.arrow_downward_rounded,
                                                  color: isDownloaded
                                                      ? scheme.primary
                                                      : scheme.onSurfaceVariant,
                                                  size: 19,
                                                ),
                                          onPressed: isDownloading
                                              ? () => services.downloads.cancelTrack(track.saveKey)
                                              : isDownloaded
                                                  ? null
                                                  : () => services.downloads.downloadTrack(track),
                                        )
                                      : null,
                                  onTap: () {
                                    Navigator.pop(ctx);
                                    if (services.audio.currentTrack?.saveKey == track.saveKey) {
                                      if (!services.audio.isPlaying) services.audio.play();
                                      NowPlayingSheet.open(context);
                                      return;
                                    }
                                    final reciterQueue = allSuwar
                                        .where((s) => r.hasSurah(s.number))
                                        .map(
                                          (s) => PlaybackTrack.fromSurahAndReciter(
                                            s,
                                            r,
                                            baseUrl: ApiSystem.baseUrl,
                                          ),
                                        )
                                        .toList(growable: false);
                                    final startIdx = reciterQueue.indexWhere(
                                      (t) => t.surahNumber == surah.number,
                                    );
                                    services.audio.playQueue(
                                      reciterQueue.isEmpty ? [track] : reciterQueue,
                                      startIndex: startIdx >= 0 ? startIdx : 0,
                                      resumeSavedPosition: true,
                                    );
                                    NowPlayingSheet.open(context);
                                  },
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

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final lang = services.storage.lang;
    final l10n = AppStrings(lang);
    final isAr = l10n.isAr;
    final scheme = Theme.of(context).colorScheme;
    final bottomPad = services.audio.currentTrack != null ? 168.0 : 104.0;

    return Center(
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 880),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 14),
              child: Text(
                l10n.bySurah,
                style: Theme.of(context).textTheme.headlineLarge,
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
              child: PillSearchField(
                hintText: isAr ? 'ابحث عن سورة...' : 'Search surahs...',
                onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
              ),
            ),
            Expanded(
              child: FutureBuilder<(List<SurahInfo>, Map<int, List<Reciter>>)>(
                future: _future,
                builder: (context, snap) {
                  if (snap.connectionState == ConnectionState.waiting) {
                    return const SurahsSkeletonList();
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
                              isAr ? 'تعذر تحميل السور' : 'Could not load surahs',
                              style: Theme.of(context).textTheme.titleMedium,
                            ),
                            const SizedBox(height: 14),
                            FilledButton(
                              onPressed: _onCatalogUpdated,
                              child: Text(isAr ? 'إعادة المحاولة' : 'Try again'),
                            ),
                          ],
                        ),
                      ),
                    );
                  }

                  final (suwar, bySurah) = snap.data!;
                  final filtered = _query.isEmpty
                      ? suwar
                      : suwar
                          .where(
                            (s) => SearchUtils.matchesSurah(
                              query: _query,
                              number: s.number,
                              nameEn: s.nameEn,
                              nameAr: s.nameAr,
                            ),
                          )
                          .toList(growable: false);

                  return ListView.builder(
                    itemExtent: 72,
                    scrollCacheExtent: const ScrollCacheExtent.pixels(600),
                    addAutomaticKeepAlives: false,
                    keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                    padding: EdgeInsets.fromLTRB(20, 6, 20, bottomPad),
                    itemCount: filtered.length,
                    itemBuilder: (context, i) {
                      final surah = filtered[i];
                      final available = bySurah[surah.number] ?? const <Reciter>[];
                      final enabled = available.isNotEmpty;

                      return DecoratedBox(
                        decoration: i < filtered.length - 1
                            ? BoxDecoration(
                                border: Border(
                                  bottom: BorderSide(
                                    color: scheme.outlineVariant.withValues(alpha: 0.4),
                                    width: 0.7,
                                  ),
                                ),
                              )
                            : const BoxDecoration(),
                        child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: enabled
                            ? () => _openReciterPicker(context, surah, suwar, available, lang)
                            : null,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            vertical: 12,
                            horizontal: 4,
                          ),
                            child: Row(
                              children: [
                                SizedBox(
                                  width: 34,
                                  child: Text(
                                    surah.number.toString().padLeft(2, '0'),
                                    style: TextStyle(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w500,
                                      color: scheme.onSurfaceVariant
                                          .withValues(alpha: 0.65),
                                      fontFeatures: const [FontFeature.tabularFigures()],
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        surah.displayName(lang),
                                        style: Theme.of(context)
                                            .textTheme
                                            .titleMedium
                                            ?.copyWith(
                                              fontSize: 15.5,
                                              color: enabled
                                                  ? null
                                                  : scheme.onSurface
                                                      .withValues(alpha: 0.4),
                                            ),
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                      const SizedBox(height: 2),
                                      Text(
                                        '${surah.ayahs} ${isAr ? 'آية' : 'Ayahs'} · '
                                        '${available.length} ${isAr ? 'قارئ' : 'reciters'}',
                                        style: Theme.of(context).textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                ),
                                if (!isAr && surah.nameAr.trim().isNotEmpty)
                                  Padding(
                                    padding: const EdgeInsetsDirectional.only(start: 8),
                                    child: ConstrainedBox(
                                      constraints: const BoxConstraints(maxWidth: 112),
                                      child: Text(
                                        surah.nameAr,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: AppTheme.arabicCalligraphy(
                                          fontSize: 19,
                                          color: scheme.onSurface.withValues(alpha: 0.85),
                                        ),
                                      ),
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
              ),
            ),
          ],
        ),
      ),
    );
  }
}
