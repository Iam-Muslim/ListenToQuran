import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/models.dart';
import '../../systems/data/api_system.dart';
import '../widgets/reciter_search_list.dart';

Future<void> openReciterSwitcherSheet(
  BuildContext context,
  PlaybackTrack current,
) async {
  final services = ServicesScope.of(context);
  final lang = services.storage.lang;
  final isAr = lang == AppLang.ar;

  final future = services.api.fetchReciters(lang: lang);
  await showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) {
      final scheme = Theme.of(ctx).colorScheme;
      return Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(ctx).bottom),
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.sizeOf(ctx).height * 0.60,
          ),
          child: SafeArea(
            top: false,
            bottom: false,
            child: FutureBuilder<ApiResult<List<Reciter>>>(
              future: future,
              builder: (_, snap) {
                if (snap.connectionState == ConnectionState.waiting) {
                  return const SizedBox(
                    height: 180,
                    child: Center(child: CircularProgressIndicator()),
                  );
                }
                if (snap.hasError) {
                  return Padding(
                    padding: const EdgeInsets.all(24),
                    child: Center(
                      child: Text(
                        isAr ? 'تعذر تحميل القراء' : 'Could not load reciters',
                        style: Theme.of(ctx).textTheme.bodyMedium,
                      ),
                    ),
                  );
                }
                final reciters = (snap.data?.data ?? const <Reciter>[])
                    .where((r) => r.hasSurah(current.surahNumber))
                    .toList(growable: false);
                return Padding(
                  padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isAr
                            ? 'تغيير القارئ · ${current.title(lang)}'
                            : 'Switch Reciter · ${current.title(lang)}',
                        style: Theme.of(ctx).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 12),
                      Flexible(
                        child: ReciterSearchList(
                          reciters: reciters,
                          favoriteSlugs: services.storage.favoriteReciterSlugs,
                          isAr: isAr,
                          searchPadding: const EdgeInsets.only(bottom: 12),
                          listPadding: EdgeInsets.zero,
                          itemSpacing: 6,
                          itemBuilder: (_, r, isFav) {
                            final isCurrent = r.slug == current.reciterSlug;
                            return Material(
                              color: isCurrent
                                  ? scheme.primaryContainer
                                  : scheme.surfaceContainer,
                              borderRadius: BorderRadius.circular(14),
                              child: ListTile(
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(14),
                                ),
                                leading: Icon(
                                  isCurrent
                                      ? Icons.graphic_eq_rounded
                                      : Icons.play_circle_outline_rounded,
                                  color: isCurrent
                                      ? scheme.primary
                                      : scheme.onSurfaceVariant,
                                ),
                                title: Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        r.displayName(lang),
                                        style: Theme.of(ctx)
                                            .textTheme
                                            .titleSmall
                                            ?.copyWith(
                                              color: isCurrent ? scheme.primary : null,
                                            ),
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
                                onTap: () async {
                                  Navigator.pop(ctx);
                                  if (isCurrent) return;
                                  // Fast path (0 network wait): map existing multi-track queue immediately.
                                  if (services.audio.queue.length > 1) {
                                    final mapped = services.audio.queue
                                        .where((t) => r.hasSurah(t.surahNumber))
                                        .map(
                                          (t) => PlaybackTrack.fromSurahAndReciter(
                                            SurahInfo(
                                              number: t.surahNumber,
                                              nameEn: t.surahNameEn,
                                              nameAr: t.surahNameAr,
                                              ayahs: 0,
                                            ),
                                            r,
                                            baseUrl: ApiSystem.baseUrl,
                                          ),
                                        )
                                        .toList(growable: false);
                                    if (mapped.length > 1) {
                                      final startIdx = mapped.indexWhere(
                                        (t) => t.surahNumber == current.surahNumber,
                                      );
                                      await services.audio.playQueue(
                                        mapped,
                                        startIndex: startIdx >= 0 ? startIdx : 0,
                                      );
                                      return;
                                    }
                                  }
                                  // Single-track queue path: load reciter's full surah list (cached or API).
                                  try {
                                    final res = await services.api.fetchReciterSurahs(
                                      r.slug,
                                      lang: lang,
                                    );
                                    if (res.data.isNotEmpty) {
                                      final tracks = res.data
                                          .map((s) => PlaybackTrack.fromReciterAndSurah(r, s))
                                          .toList(growable: false);
                                      final startIdx = tracks.indexWhere(
                                        (t) => t.surahNumber == current.surahNumber,
                                      );
                                      await services.audio.playQueue(
                                        tracks,
                                        startIndex: startIdx >= 0 ? startIdx : 0,
                                      );
                                      return;
                                    }
                                  } catch (_) {}
                                  final switched = PlaybackTrack.fromSurahAndReciter(
                                    SurahInfo(
                                      number: current.surahNumber,
                                      nameEn: current.surahNameEn,
                                      nameAr: current.surahNameAr,
                                      ayahs: 0,
                                    ),
                                    r,
                                    baseUrl: ApiSystem.baseUrl,
                                  );
                                  await services.audio.playQueue([switched]);
                                },
                              ),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ),
        ),
      );
    },
  );
}

String _fmt(Duration d) {
  final h = d.inHours;
  final m = d.inMinutes.remainder(60).toString().padLeft(2, '0');
  final s = d.inSeconds.remainder(60).toString().padLeft(2, '0');
  return h > 0 ? '$h:$m:$s' : '$m:$s';
}

Future<void> openSleepTimerSheet(BuildContext context) async {
  final services = ServicesScope.of(context);
  final audio = services.audio;
  final isAr = services.storage.lang == AppLang.ar;
  int customMinutes = 20;

  await showModalBottomSheet<void>(
    context: context,
    showDragHandle: true,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) {
      return ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(ctx).height * 0.60,
        ),
        child: ListenableBuilder(
        listenable: Listenable.merge([audio, audio.sleepRemainingListenable]),
        builder: (ctx, _) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final scheme = Theme.of(ctx).colorScheme;
          final rem = audio.sleepRemaining;
          final isOff = rem == null && !audio.stopAfterCurrentSurah;

          Widget preset(String label, bool active, VoidCallback onTap) {
            return Material(
              color: active ? scheme.onSurface : scheme.surfaceContainer,
              borderRadius: BorderRadius.circular(999),
              child: InkWell(
                borderRadius: BorderRadius.circular(999),
                onTap: () {
                  onTap();
                  Navigator.pop(ctx);
                },
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 15, vertical: 9),
                  child: Text(
                    label,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: active ? scheme.surface : scheme.onSurface,
                    ),
                  ),
                ),
              ),
            );
          }

          return Directionality(
            textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
            child: SafeArea(
              top: false,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(22, 4, 22, 16),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(Icons.timer_rounded, color: scheme.primary, size: 22),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            isAr ? 'مؤقت النوم' : 'Sleep Timer',
                            style: Theme.of(ctx).textTheme.titleLarge,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        if (rem != null)
                          Text(
                            _fmt(rem),
                            style: TextStyle(
                              color: scheme.primary,
                              fontWeight: FontWeight.w700,
                              fontFeatures: const [FontFeature.tabularFigures()],
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        preset(
                          isAr ? 'إيقاف' : 'Off',
                          isOff,
                          audio.cancelSleepTimer,
                        ),
                        for (final m in const [5, 15, 30, 45, 60])
                          preset(
                            '$m ${isAr ? 'د' : 'min'}',
                            false,
                            () => audio.setSleepTimer(Duration(minutes: m)),
                          ),
                        preset(
                          isAr ? 'نهاية السورة' : 'End of Surah',
                          audio.stopAfterCurrentSurah,
                          audio.setSleepAfterCurrentSurah,
                        ),
                      ],
                    ),
                    const SizedBox(height: 22),
                    Container(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                      decoration: BoxDecoration(
                        color: scheme.surfaceContainer,
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: Text(
                                  isAr ? 'وقت مخصص' : 'Custom Duration',
                                  style: Theme.of(ctx).textTheme.titleSmall,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Text(
                                '$customMinutes ${isAr ? 'دقيقة' : 'min'}',
                                style: TextStyle(
                                  color: scheme.primary,
                                  fontWeight: FontWeight.w700,
                                  fontFeatures: const [FontFeature.tabularFigures()],
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Directionality(
                            textDirection: TextDirection.ltr,
                            child: Slider(
                              min: 1,
                              max: 180,
                              divisions: 179,
                              value: customMinutes.toDouble(),
                              onChanged: (v) =>
                                  setModalState(() => customMinutes = v.round()),
                            ),
                          ),
                          const SizedBox(height: 6),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: () {
                                audio.setSleepTimer(Duration(minutes: customMinutes));
                                Navigator.pop(ctx);
                              },
                              child: Text(
                                isAr
                                    ? 'تشغيل المؤقت ($customMinutes دقيقة)'
                                    : 'Start $customMinutes min timer',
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
          );
        },
      ),
      ),
      );
    },
  );
}

