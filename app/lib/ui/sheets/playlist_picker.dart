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
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) {
      final scheme = Theme.of(ctx).colorScheme;
      return ListenableBuilder(
        listenable: services.playlists,
        builder: (_, __) {
          final list = services.playlists.playlists;
          return SafeArea(
            top: false,
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.sizeOf(ctx).height * 0.70,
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
                          await services.playlists.toggleFavoriteTrack(
                            track,
                            isAr: l10n.isAr,
                          );
                          if (ctx.mounted) Navigator.pop(ctx);
                        },
                        child: Text(
                          l10n.isAr
                              ? 'إنشاء "المفضلة" وإضافة السورة'
                              : 'Make "My Favorites" & Add',
                        ),
                      ),
                    )
                  else ...[
                    Flexible(
                      child: ListView.separated(
                        itemCount: list.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (_, i) {
                          final pl = list[i];
                          final alreadyIn =
                              pl.tracks.any((t) => t.saveKey == track.saveKey);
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
                                  alreadyIn
                                      ? Icons.check_rounded
                                      : Icons.queue_music_rounded,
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
                              trailing: alreadyIn
                                  ? Icon(
                                      Icons.check_circle_rounded,
                                      size: 18,
                                      color: scheme.primary,
                                    )
                                  : null,
                              onTap: () async {
                                await services.playlists.addTrack(pl.id, track);
                                if (ctx.mounted) {
                                  Navigator.pop(ctx);
                                  messenger.showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        alreadyIn
                                            ? (l10n.isAr
                                                ? 'موجودة بالفعل في ${pl.name}'
                                                : 'Already in ${pl.name}')
                                            : (l10n.isAr
                                                ? 'تمت الإضافة إلى ${pl.name}'
                                                : 'Added to ${pl.name}'),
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
                    const SizedBox(height: 10),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton.icon(
                        icon: const Icon(Icons.add_rounded, size: 18),
                        label: Text(l10n.newPlaylist),
                        onPressed: () async {
                          final ctrl = TextEditingController();
                          final name = await showDialog<String>(
                            context: ctx,
                            builder: (dCtx) => AlertDialog(
                              title: Text(l10n.newPlaylist),
                              content: TextField(
                                controller: ctrl,
                                autofocus: true,
                                textInputAction: TextInputAction.done,
                                onSubmitted: (v) => Navigator.pop(dCtx, v),
                                decoration: InputDecoration(
                                  hintText: l10n.isAr
                                      ? 'مثال: سور الصباح'
                                      : 'e.g. Friday Surahs',
                                ),
                              ),
                              actions: [
                                TextButton(
                                  onPressed: () => Navigator.pop(dCtx),
                                  child: Text(l10n.isAr ? 'إلغاء' : 'Cancel'),
                                ),
                                FilledButton(
                                  onPressed: () => Navigator.pop(dCtx, ctrl.text),
                                  child: Text(l10n.isAr ? 'إنشاء' : 'Make'),
                                ),
                              ],
                            ),
                          );
                          Future<void>.delayed(const Duration(milliseconds: 300), ctrl.dispose);
                          if (name != null && name.trim().isNotEmpty) {
                            final pl = await services.playlists.createPlaylist(name);
                            await services.playlists.addTrack(pl.id, track);
                            if (ctx.mounted) Navigator.pop(ctx);
                          }
                        },
                      ),
                    ),
                  ],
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
