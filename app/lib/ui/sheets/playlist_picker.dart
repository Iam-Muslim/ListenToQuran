import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/l10n.dart';
import '../../core/models.dart';
import '../widgets/surah_badge.dart';

Future<void> showAddToPlaylistSheet(BuildContext context, PlaybackTrack track) async {
  final services = ServicesScope.of(context);
  final messenger = ScaffoldMessenger.of(context);
  final l10n = AppStrings(services.storage.lang);

  await showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    builder: (ctx) {
      final scheme = Theme.of(ctx).colorScheme;
      return ListenableBuilder(
        listenable: services.playlists,
        builder: (_, __) {
          final list = services.playlists.playlists;
          return ConstrainedBox(
            constraints: BoxConstraints(
              maxHeight: MediaQuery.sizeOf(ctx).height * 0.60,
            ),
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 16),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Row(
                    children: [
                      SurahBadge(number: track.surahNumber, isActive: true),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              l10n.addToPlaylist,
                              style: Theme.of(ctx).textTheme.titleLarge,
                            ),
                            Text(
                              track.title(l10n.lang),
                              style: Theme.of(ctx).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 16),
                  if (list.isEmpty)
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton(
                        onPressed: () async {
                          final pl = await services.playlists.createPlaylist(
                            l10n.isAr ? 'مفضلتي' : 'My Favorites',
                          );
                          await services.playlists.addTrack(pl.id, track);
                          if (ctx.mounted) Navigator.pop(ctx);
                        },
                        child: Text(
                          l10n.isAr
                              ? 'إنشاء "مفضلتي" وإضافة السورة'
                              : 'Make "My Favorites" & Add',
                        ),
                      ),
                    )
                  else
                    Flexible(
                      child: ListView.separated(
                        itemCount: list.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final pl = list[i];
                          return Material(
                            color: scheme.surfaceContainer,
                            borderRadius: BorderRadius.circular(16),
                            child: ListTile(
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(16),
                              ),
                              leading: Container(
                                width: 38,
                                height: 38,
                                decoration: BoxDecoration(
                                  color: scheme.primaryContainer,
                                  borderRadius: BorderRadius.circular(11),
                                ),
                                child: Icon(
                                  Icons.queue_music_rounded,
                                  color: scheme.primary,
                                  size: 19,
                                ),
                              ),
                              title: Text(
                                pl.name,
                                style: Theme.of(ctx).textTheme.titleSmall,
                              ),
                              subtitle: Text(
                                '${pl.tracks.length} ${l10n.isAr ? 'سورة' : 'tracks'}',
                                style: Theme.of(ctx).textTheme.bodySmall,
                              ),
                              onTap: () async {
                                await services.playlists.addTrack(pl.id, track);
                                if (ctx.mounted) {
                                  Navigator.pop(ctx);
                                  messenger.showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        l10n.isAr
                                            ? 'تمت الإضافة إلى ${pl.name}'
                                            : 'Added to ${pl.name}',
                                      ),
                                    ),
                                  );
                                }
                              },
                            ),
                          );
                        },
                      ),
                    ),
                ],
              ),
            ),
          );
        },
      );
    },
  );
}
