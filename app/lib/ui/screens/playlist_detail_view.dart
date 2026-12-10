import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../../core/search_utils.dart';
import '../player/now_playing_screen.dart';
import '../widgets/pill_search_field.dart';
import '../widgets/reciter_search_list.dart';
import '../widgets/surah_badge.dart';

class PlaylistDetailView extends StatefulWidget {
  final String playlistId;

  const PlaylistDetailView({super.key, required this.playlistId});

  @override
  State<PlaylistDetailView> createState() => _PlaylistDetailViewState();
}

class _PlaylistDetailViewState extends State<PlaylistDetailView> {
  Listenable? _mergedListenable;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    _mergedListenable ??= Listenable.merge([
      services.playlists,
      services.audio,
    ]);
  }

  Future<bool> _confirmRemoval(
    BuildContext context, {
    required String title,
    required String message,
    required bool isAr,
  }) async {
    final scheme = Theme.of(context).colorScheme;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: Text(isAr ? 'إلغاء' : 'Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: scheme.error,
              foregroundColor: scheme.onError,
            ),
            onPressed: () => Navigator.pop(ctx, true),
            child: Text(isAr ? 'حذف' : 'Remove'),
          ),
        ],
      ),
    );
    return confirmed == true;
  }

  Future<void> _rename(BuildContext context, UserPlaylist pl) async {
    final services = ServicesScope.of(context);
    final l10n = AppStrings(services.storage.lang);
    final ctrl = TextEditingController(text: pl.name);
    final updated = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.isAr ? 'إعادة تسمية القائمة' : 'Rename Playlist'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          textInputAction: TextInputAction.done,
          onSubmitted: (v) => Navigator.pop(ctx, v),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.isAr ? 'إلغاء' : 'Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text),
            child: Text(l10n.isAr ? 'حفظ' : 'Save'),
          ),
        ],
      ),
    );
    Future<void>.delayed(const Duration(milliseconds: 300), ctrl.dispose);
    if (updated != null && updated.trim().isNotEmpty) {
      await services.playlists.renamePlaylist(pl.id, updated);
    }
  }

  Future<void> _openAddSurahsSheet(BuildContext context, String plId) async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      showDragHandle: true,
      builder: (_) => FractionallySizedBox(
        heightFactor: 0.60,
        child: _AddSurahsToPlaylistSheet(playlistId: plId),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final playlists = services.playlists;
    final audio = services.audio;
    final storage = services.storage;

    return ListenableBuilder(
      listenable: _mergedListenable!,
      builder: (context, _) {
        final lang = storage.lang;
        final l10n = AppStrings(lang);
        final scheme = Theme.of(context).colorScheme;
        final match = playlists.playlists.where((p) => p.id == widget.playlistId);
        if (match.isEmpty) {
          return Scaffold(
            appBar: AppBar(),
            body: Center(
              child: Text(l10n.isAr ? 'تم حذف القائمة' : 'Playlist deleted'),
            ),
          );
        }
        final pl = match.first;

        final mq = MediaQuery.of(context);
        final effectiveTop = mq.padding.top > 0 ? mq.padding.top : mq.viewPadding.top;
        return MediaQuery(
          data: mq.copyWith(
            padding: mq.padding.copyWith(
              top: effectiveTop,
              left: mq.padding.left > 0 ? mq.padding.left : mq.viewPadding.left,
              right: mq.padding.right > 0 ? mq.padding.right : mq.viewPadding.right,
              bottom: mq.padding.bottom > 0 ? mq.padding.bottom : mq.viewPadding.bottom,
            ),
          ),
          child: Directionality(
          textDirection: l10n.isAr ? TextDirection.rtl : TextDirection.ltr,
          child: Scaffold(
            appBar: AppBar(
              title: Text(pl.name, maxLines: 1, overflow: TextOverflow.ellipsis),
              actions: [
                IconButton(
                  tooltip: l10n.isAr ? 'إعادة تسمية' : 'Rename',
                  icon: const Icon(Icons.edit_outlined, size: 20),
                  onPressed: () => _rename(context, pl),
                ),
                IconButton(
                  tooltip: l10n.isAr ? 'حذف القائمة' : 'Delete',
                  icon: Icon(Icons.delete_outline_rounded, size: 20, color: scheme.error),
                  onPressed: () async {
                    final ok = await _confirmRemoval(
                      context,
                      title: l10n.isAr ? 'حذف القائمة' : 'Delete Playlist',
                      message: l10n.isAr
                          ? 'هل تريد حذف قائمة «${pl.name}»؟'
                          : 'Delete playlist "${pl.name}"?',
                      isAr: l10n.isAr,
                    );
                    if (!ok) return;
                    await playlists.deletePlaylist(pl.id);
                    if (context.mounted) Navigator.pop(context);
                  },
                ),
              ],
            ),
            body: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 860),
                child: Column(
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                      child: Align(
                        alignment: AlignmentDirectional.centerStart,
                        child: Wrap(
                          spacing: 10,
                          runSpacing: 10,
                          children: [
                            if (pl.tracks.isNotEmpty)
                              FilledButton.icon(
                                onPressed: () {
                                audio.playQueue(pl.tracks);
                                NowPlayingSheet.open(context);
                              },
                                icon: const Icon(Icons.play_arrow_rounded, size: 20),
                                label: Text(l10n.isAr ? 'تشغيل الكل' : 'Play All'),
                              ),
                            OutlinedButton(
                              style: OutlinedButton.styleFrom(
                                shape: const StadiumBorder(),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 18,
                                  vertical: 12,
                                ),
                              ),
                              onPressed: () => _openAddSurahsSheet(context, pl.id),
                              child: Text(l10n.isAr ? 'إضافة سور' : 'Add Surahs'),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const Divider(height: 1),
                    Expanded(
                      child: pl.tracks.isEmpty
                          ? Center(
                              child: Padding(
                                padding: const EdgeInsets.all(28),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      Icons.queue_music_rounded,
                                      size: 46,
                                      color: scheme.onSurfaceVariant,
                                    ),
                                    const SizedBox(height: 12),
                                    Text(
                                      l10n.isAr
                                          ? 'هذه القائمة فارغة'
                                          : 'This playlist is empty',
                                      style: Theme.of(context).textTheme.titleMedium,
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      l10n.isAr
                                          ? 'أضف سوراً من أي قارئ للاستماع بالترتيب'
                                          : 'Add surahs from any reciter to build your list.',
                                      style: Theme.of(context).textTheme.bodySmall,
                                      textAlign: TextAlign.center,
                                    ),
                                    const SizedBox(height: 16),
                                    FilledButton(
                                      onPressed: () =>
                                          _openAddSurahsSheet(context, pl.id),
                                      child: Text(l10n.isAr ? 'إضافة سور' : 'Add Surahs'),
                                    ),
                                  ],
                                ),
                              ),
                            )
                          : ReorderableListView.builder(
                              buildDefaultDragHandles: false,
                              padding: const EdgeInsets.fromLTRB(12, 8, 12, 32),
                              itemCount: pl.tracks.length,
                              onReorderItem: (oldIdx, newIdx) =>
                                  playlists.reorderTrack(pl.id, oldIdx, newIdx),
                              itemBuilder: (context, i) {
                                final t = pl.tracks[i];
                                final active = audio.currentTrack?.saveKey == t.saveKey;
                                return ReorderableDelayedDragStartListener(
                                  key: ValueKey('pl_${pl.id}_${t.saveKey}'),
                                  index: i,
                                  child: Dismissible(
                                    key: ValueKey('pl_d_${pl.id}_${t.saveKey}'),
                                  direction: DismissDirection.endToStart,
                                  confirmDismiss: (_) => _confirmRemoval(
                                    context,
                                    title: l10n.isAr ? 'إزالة السورة' : 'Remove Surah',
                                    message: l10n.isAr
                                        ? 'هل تريد إزالة «${t.title(lang)}» من القائمة؟'
                                        : 'Remove "${t.title(lang)}" from this playlist?',
                                    isAr: l10n.isAr,
                                  ),
                                  onDismissed: (_) =>
                                      playlists.removeTrack(pl.id, t.saveKey),
                                  background: Container(
                                    alignment: AlignmentDirectional.centerEnd,
                                    padding: const EdgeInsets.symmetric(horizontal: 20),
                                    color: scheme.error.withValues(alpha: 0.15),
                                    child: Icon(
                                      Icons.delete_outline_rounded,
                                      color: scheme.error,
                                    ),
                                  ),
                                  child: ListTile(
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(14),
                                    ),
                                    leading: SurahBadge(
                                      number: t.surahNumber,
                                      isActive: active,
                                      isPlaying: audio.isPlaying,
                                    ),
                                    title: Text(
                                      t.title(lang),
                                      style: Theme.of(context)
                                          .textTheme
                                          .titleSmall
                                          ?.copyWith(
                                            color: active ? scheme.primary : null,
                                          ),
                                    ),
                                    subtitle: Text(
                                      t.subtitle(lang),
                                      style: Theme.of(context).textTheme.bodySmall,
                                    ),
                                    trailing: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        IconButton(
                                          icon: Icon(
                                            Icons.close_rounded,
                                            size: 18,
                                            color: scheme.onSurfaceVariant,
                                          ),
                                          onPressed: () async {
                                            final ok = await _confirmRemoval(
                                              context,
                                              title: l10n.isAr ? 'إزالة السورة' : 'Remove Surah',
                                              message: l10n.isAr
                                                  ? 'هل تريد إزالة «${t.title(lang)}» من القائمة؟'
                                                  : 'Remove "${t.title(lang)}" from this playlist?',
                                              isAr: l10n.isAr,
                                            );
                                            if (ok) {
                                              await playlists.removeTrack(pl.id, t.saveKey);
                                            }
                                          },
                                        ),
                                        ReorderableDragStartListener(
                                          index: i,
                                          child: Padding(
                                            padding: const EdgeInsets.all(8),
                                            child: Icon(
                                              Icons.drag_handle_rounded,
                                              size: 20,
                                              color: scheme.onSurfaceVariant,
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                    onTap: () {
                                      if (active) {
                                        if (!audio.isPlaying) audio.play();
                                        NowPlayingSheet.open(context);
                                        return;
                                      }
                                      audio.playQueue(pl.tracks, startIndex: i);
                                      NowPlayingSheet.open(context);
                                    },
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
          ),
          ),
        );
      },
    );
  }
}

class _AddSurahsToPlaylistSheet extends StatefulWidget {
  final String playlistId;
  const _AddSurahsToPlaylistSheet({required this.playlistId});

  @override
  State<_AddSurahsToPlaylistSheet> createState() => _AddSurahsToPlaylistSheetState();
}

class _AddSurahsToPlaylistSheetState extends State<_AddSurahsToPlaylistSheet> {
  Future<ApiResult<List<Reciter>>>? _recitersFuture;
  Future<ApiResult<List<SurahAudio>>>? _surahsFuture;
  Reciter? _selectedReciter;
  String _query = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    _recitersFuture ??= services.api.fetchReciters(lang: services.storage.lang);
  }

  void _pickReciter(Reciter r) {
    final services = ServicesScope.of(context);
    setState(() {
      _selectedReciter = r;
      _query = '';
      _surahsFuture = services.api.fetchReciterSurahs(
        r.slug,
        lang: services.storage.lang,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final lang = services.storage.lang;
    final isAr = lang == AppLang.ar;
    final scheme = Theme.of(context).colorScheme;

    return ListenableBuilder(
      listenable: services.playlists,
      builder: (context, _) {
        final pl = services.playlists.playlists
            .where((p) => p.id == widget.playlistId)
            .firstOrNull;
        final existingKeys =
            pl?.tracks.map((t) => t.saveKey).toSet() ?? const <String>{};

        return Directionality(
          textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              20,
              0,
              20,
              16 + MediaQuery.viewInsetsOf(context).bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    if (_selectedReciter != null)
                      IconButton(
                        icon: const Icon(Icons.arrow_back_rounded),
                        onPressed: () => setState(() => _selectedReciter = null),
                      ),
                    Expanded(
                      child: Text(
                        _selectedReciter == null
                            ? (isAr ? 'اختر القارئ' : 'Choose Reciter')
                            : _selectedReciter!.displayName(lang),
                        style: Theme.of(context).textTheme.titleLarge,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    TextButton(
                      onPressed: () => Navigator.pop(context),
                      child: Text(isAr ? 'تم' : 'Done'),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                if (_selectedReciter == null)
                  Expanded(
                    child: FutureBuilder<ApiResult<List<Reciter>>>(
                      future: _recitersFuture,
                      builder: (_, snap) {
                        if (snap.connectionState == ConnectionState.waiting) {
                          return const Center(child: CircularProgressIndicator());
                        }
                        if (snap.hasError) {
                          return Center(
                            child: Text(
                              isAr ? 'تعذر تحميل القراء' : 'Could not load reciters',
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                          );
                        }
                        return ReciterSearchList(
                          reciters: snap.data?.data ?? const <Reciter>[],
                          favoriteSlugs: services.storage.favoriteReciterSlugs,
                          isAr: isAr,
                          searchPadding: const EdgeInsets.only(bottom: 10),
                          listPadding: EdgeInsets.zero,
                          showDividerBetweenItems: true,
                          itemBuilder: (_, r, isFav) => ListTile(
                            title: Row(
                              children: [
                                Flexible(
                                  child: Text(
                                    r.displayName(lang),
                                    style: Theme.of(context).textTheme.titleSmall,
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
                            subtitle: Text(
                              '${r.surahTotal} ${isAr ? 'سورة' : 'Surahs'}',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            trailing: Icon(
                              isAr ? Icons.chevron_left_rounded : Icons.chevron_right_rounded,
                              color: scheme.onSurfaceVariant,
                            ),
                            onTap: () => _pickReciter(r),
                          ),
                        );
                      },
                    ),
                  )
                else ...[
                  PillSearchField(
                    hintText: isAr ? 'ابحث عن سورة...' : 'Search surahs...',
                    onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
                  ),
                  const SizedBox(height: 10),
                  Expanded(
                    child: FutureBuilder<ApiResult<List<SurahAudio>>>(
                      future: _surahsFuture,
                      builder: (_, snap) {
                        if (snap.connectionState == ConnectionState.waiting) {
                          return const Center(child: CircularProgressIndicator());
                        }
                        if (snap.hasError) {
                          return Center(
                            child: Text(
                              isAr ? 'تعذر تحميل السور' : 'Could not load surahs',
                              style: Theme.of(context).textTheme.bodyMedium,
                            ),
                          );
                        }
                        final all = snap.data?.data ?? const <SurahAudio>[];
                        final filtered = all
                            .where(
                              (s) => SearchUtils.matchesSurah(
                                query: _query,
                                number: s.number,
                                nameEn: s.nameEn,
                                nameAr: s.nameAr,
                              ),
                            )
                            .toList(growable: false);

                        return ListView.separated(
                          keyboardDismissBehavior:
                              ScrollViewKeyboardDismissBehavior.onDrag,
                          itemCount: filtered.length,
                          separatorBuilder: (_, __) => const Divider(height: 1),
                          itemBuilder: (_, i) {
                            final s = filtered[i];
                            final track = PlaybackTrack.fromReciterAndSurah(
                              _selectedReciter!,
                              s,
                            );
                            final added = existingKeys.contains(track.saveKey);
                            return ListTile(
                              leading: SurahBadge(number: s.number, isActive: added),
                              title: Text(
                                s.displayName(lang),
                                style: Theme.of(context).textTheme.titleSmall,
                              ),
                              trailing: IconButton(
                                icon: Icon(
                                  added
                                      ? Icons.check_circle_rounded
                                      : Icons.radio_button_unchecked_rounded,
                                  color: added
                                      ? scheme.primary
                                      : scheme.onSurfaceVariant,
                                ),
                                onPressed: () {
                                  if (added) {
                                    services.playlists.removeTrack(
                                      widget.playlistId,
                                      track.saveKey,
                                    );
                                  } else {
                                    services.playlists.addTrack(
                                      widget.playlistId,
                                      track,
                                    );
                                  }
                                },
                              ),
                              onTap: () {
                                if (added) {
                                  services.playlists.removeTrack(
                                    widget.playlistId,
                                    track.saveKey,
                                  );
                                } else {
                                  services.playlists.addTrack(
                                    widget.playlistId,
                                    track,
                                  );
                                }
                              },
                            );
                          },
                        );
                      },
                    ),
                  ),
                ],
              ],
            ),
          ),
        );
      },
    );
  }
}
