import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../player/now_playing_screen.dart';
import 'playlist_detail_view.dart';
import '../widgets/surah_badge.dart';

class LibraryView extends StatefulWidget {
  const LibraryView({super.key});

  @override
  State<LibraryView> createState() => _LibraryViewState();
}

class _LibraryViewState extends State<LibraryView> {
  Listenable? _mergedListenable;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = ServicesScope.of(context);
    _mergedListenable ??= Listenable.merge([
      services.storage,
      services.audio,
      services.downloads,
      services.playlists,
    ]);
  }

  Future<void> _showCreatePlaylistDialog(BuildContext context) async {
    final controller = TextEditingController();
    final services = ServicesScope.of(context);
    final l10n = AppStrings(services.storage.lang);

    final name = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.newPlaylist),
        content: TextField(
          controller: controller,
          autofocus: true,
          textInputAction: TextInputAction.done,
          onSubmitted: (v) => Navigator.pop(ctx, v),
          decoration: InputDecoration(
            hintText: l10n.isAr ? 'مثال: سور الصباح' : 'e.g. Friday Surahs',
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(l10n.isAr ? 'إلغاء' : 'Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, controller.text),
            child: Text(l10n.isAr ? 'إنشاء' : 'Make'),
          ),
        ],
      ),
    );
    Future<void>.delayed(const Duration(milliseconds: 300), controller.dispose);
    if (name != null && name.trim().isNotEmpty) {
      final created = await services.playlists.createPlaylist(name);
      if (context.mounted) {
        await Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => PlaylistDetailView(playlistId: created.id),
          ),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final storage = services.storage;
    final audio = services.audio;
    final downloads = services.downloads;
    final playlists = services.playlists;
    final scheme = Theme.of(context).colorScheme;

    return ListenableBuilder(
      listenable: _mergedListenable!,
      builder: (context, _) {
        final lang = storage.lang;
        final l10n = AppStrings(lang);
        final recent = storage.recentTracks;
        final bottomPad = audio.currentTrack != null ? 168.0 : 104.0;

        return Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 880),
            child: ListView(
              padding: EdgeInsets.fromLTRB(20, 18, 20, bottomPad),
              children: [
                Text(
                  l10n.library,
                  style: Theme.of(context).textTheme.headlineLarge,
                ),
                const SizedBox(height: 22),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        l10n.playlists,
                        style: Theme.of(context).textTheme.titleLarge,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: () => _showCreatePlaylistDialog(context),
                      child: Text(l10n.isAr ? 'جديد' : 'New'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (playlists.playlists.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Text(
                      l10n.isAr
                          ? 'أنشئ قوائم تشغيل مخصصة للسور المفضلة لديك.'
                          : 'Make custom playlists for your favorite surahs.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  )
                else
                  for (final pl in playlists.playlists)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: Material(
                        color: scheme.surfaceContainer,
                        borderRadius: BorderRadius.circular(18),
                        clipBehavior: Clip.antiAlias,
                        child: ListTile(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                        ),
                        leading: Container(
                          width: 42,
                          height: 42,
                          decoration: BoxDecoration(
                            color: scheme.primaryContainer,
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Icon(
                            Icons.queue_music_rounded,
                            color: scheme.primary,
                            size: 20,
                          ),
                        ),
                        title: Text(
                          pl.name,
                          style: Theme.of(context).textTheme.titleSmall,
                        ),
                        subtitle: Text(
                          '${pl.tracks.length} ${l10n.isAr ? 'سورة' : 'tracks'}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        trailing: Icon(
                          l10n.isAr ? Icons.chevron_left_rounded : Icons.chevron_right_rounded,
                          color: scheme.onSurfaceVariant,
                        ),
                        onTap: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => PlaylistDetailView(playlistId: pl.id),
                          ),
                        ),
                      ),
                      ),
                    ),
                const SizedBox(height: 28),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        l10n.recentlyPlayed,
                        style: Theme.of(context).textTheme.titleLarge,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    const SizedBox(width: 8),
                    if (recent.isNotEmpty)
                      TextButton(
                        onPressed: storage.clearRecentTracks,
                        child: Text(l10n.isAr ? 'مسح' : 'Clear'),
                      ),
                  ],
                ),
                const SizedBox(height: 10),
                if (recent.isEmpty)
                  Container(
                    padding: const EdgeInsets.all(20),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(18),
                    ),
                    child: Text(
                      l10n.isAr
                          ? 'ستظهر هنا السور التي تستمع إليها مؤخراً'
                          : 'Surahs you play will appear here for quick resume.',
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  )
                else
                  for (int i = 0; i < recent.length; i++) ...[
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 4,
                        vertical: 2,
                      ),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                      leading: SurahBadge(number: recent[i].surahNumber),
                      title: Row(
                        children: [
                          Flexible(
                            child: Text(
                              recent[i].title(lang),
                              style: Theme.of(context).textTheme.titleSmall,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                          if (downloads.isDownloaded(recent[i].saveKey)) ...[
                            const SizedBox(width: 5),
                            Icon(
                              Icons.offline_pin_rounded,
                              size: 14,
                              color: scheme.primary,
                            ),
                          ],
                        ],
                      ),
                      subtitle: Text(
                        recent[i].subtitle(lang),
                        style: Theme.of(context).textTheme.bodySmall,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                      trailing: PopupMenuButton<String>(
                            icon: Icon(
                              Icons.more_horiz_rounded,
                              color: scheme.onSurfaceVariant,
                            ),
                            onSelected: (action) {
                              if (action == 'next') audio.playNext(recent[i]);
                              if (action == 'queue') audio.addToQueue(recent[i]);
                            },
                        itemBuilder: (_) => [
                          PopupMenuItem(value: 'next', child: Text(l10n.playNext)),
                          PopupMenuItem(
                            value: 'queue',
                            child: Text(l10n.addToQueue),
                          ),
                        ],
                      ),
                      onTap: () {
                          if (audio.currentTrack?.saveKey == recent[i].saveKey) {
                            if (!audio.isPlaying) audio.play();
                            NowPlayingSheet.open(context);
                            return;
                          }
                          audio.playQueue(
                            recent,
                            startIndex: i,
                            resumeSavedPosition: true,
                          );
                          NowPlayingSheet.open(context);
                        },
                    ),
                    if (i < recent.length - 1) const Divider(height: 1),
                  ],
              ],
            ),
          ),
        );
      },
    );
  }
}
