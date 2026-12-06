import 'package:flutter/material.dart';
import '../../app/app_services.dart';
import '../../core/models.dart';

Future<void> showAppSettings(BuildContext context) async {
  final size = MediaQuery.sizeOf(context);
  if (size.width >= 700) {
    await showDialog<void>(
      context: context,
      builder: (_) => Dialog(
        insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
        clipBehavior: Clip.antiAlias,
        child: ConstrainedBox(
          constraints: BoxConstraints(
            maxWidth: 440,
            maxHeight: size.height * 0.60,
          ),
          child: const SettingsSheet(isDialog: true),
        ),
      ),
    );
  } else {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      clipBehavior: Clip.antiAlias,
      builder: (_) => ConstrainedBox(
        constraints: BoxConstraints(maxHeight: size.height * 0.60),
        child: const SettingsSheet(isDialog: false),
      ),
    );
  }
}

class SettingsSheet extends StatefulWidget {
  final bool isDialog;

  const SettingsSheet({super.key, this.isDialog = false});

  @override
  State<SettingsSheet> createState() => _SettingsSheetState();
}

class _SettingsSheetState extends State<SettingsSheet> {
  int _cacheBytes = 0;
  int _offlineBytes = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _refreshStorage());
  }

  Future<void> _refreshStorage() async {
    if (!mounted) return;
    final downloads = ServicesScope.of(context).downloads;
    final c = await downloads.getStreamCacheBytes();
    final o = await downloads.getOfflineBytes();
    if (mounted) {
      setState(() {
        _cacheBytes = c;
        _offlineBytes = o;
      });
    }
  }

  String _fmtSize(int bytes, {required bool isAr}) {
    final mb = bytes / (1024 * 1024);
    if (mb >= 1024) {
      return '${(mb / 1024).toStringAsFixed(2)} ${isAr ? 'غ.ب' : 'GB'}';
    }
    return '${mb.toStringAsFixed(1)} ${isAr ? 'م.ب' : 'MB'}';
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final storage = services.storage;
    final downloads = services.downloads;
    final scheme = Theme.of(context).colorScheme;

    return ListenableBuilder(
      listenable: storage,
      builder: (context, _) {
        final isAr = storage.lang == AppLang.ar;

        return Directionality(
          textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
          child: Container(
            color: scheme.surface,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (!widget.isDialog) ...[
                  const SizedBox(height: 10),
                  Container(
                    width: 38,
                    height: 4,
                    decoration: BoxDecoration(
                      color: scheme.outline,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ],
                Padding(
                  padding: const EdgeInsets.fromLTRB(22, 16, 16, 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          isAr ? 'الإعدادات' : 'Settings',
                          style: Theme.of(context).textTheme.headlineSmall,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Material(
                        color: scheme.surfaceContainer,
                        shape: const CircleBorder(),
                        child: IconButton(
                          tooltip: isAr ? 'إغلاق' : 'Close',
                          icon: Icon(
                            Icons.close_rounded,
                            size: 19,
                            color: scheme.onSurfaceVariant,
                          ),
                          onPressed: () => Navigator.of(context).pop(),
                        ),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Flexible(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _SectionLabel(isAr ? 'المظهر واللغة' : 'APPEARANCE & LANGUAGE'),
                        const SizedBox(height: 8),
                        _SettingsCard(
                          children: [
                            Padding(
                              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                              child: Row(
                                children: [
                                  const _LeadingIcon(icon: Icons.contrast_rounded),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Text(
                                      isAr ? 'المظهر' : 'Theme',
                                      style: Theme.of(context).textTheme.titleSmall,
                                    ),
                                  ),
                                  _DualPillToggle<AppThemeMode>(
                                    selected: storage.themeMode,
                                    left: (AppThemeMode.white, isAr ? 'أبيض' : 'White'),
                                    right: (AppThemeMode.black, isAr ? 'أسود' : 'Black'),
                                    onSelected: storage.setThemeMode,
                                  ),
                                ],
                              ),
                            ),
                            const Divider(height: 1, indent: 56),
                            Padding(
                              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                              child: Row(
                                children: [
                                  const _LeadingIcon(icon: Icons.translate_rounded),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: Text(
                                      isAr ? 'اللغة' : 'Language',
                                      style: Theme.of(context).textTheme.titleSmall,
                                    ),
                                  ),
                                  _DualPillToggle<AppLang>(
                                    selected: storage.lang,
                                    left: (AppLang.en, 'English'),
                                    right: (AppLang.ar, 'العربية'),
                                    onSelected: storage.setLang,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 22),
                        _SectionLabel(
                          downloads.supportsOfflineStorage
                              ? (isAr ? 'التشغيل والتخزين' : 'PLAYBACK & STORAGE')
                              : (isAr ? 'التشغيل' : 'PLAYBACK'),
                        ),
                        const SizedBox(height: 8),
                        _SettingsCard(
                          children: [
                            _SwitchRow(
                              icon: Icons.high_quality_rounded,
                              title: isAr
                                  ? 'صوت نقي بدون ضغط (FLAC)'
                                  : 'Lossless Audio (FLAC)',
                              subtitle: isAr
                                  ? 'جودة استوديو 48 كيلوهرتز. يستهلك ضعف باقة الإنترنت ومساحة التخزين.'
                                  : 'Studio 48 kHz quality. Uses ~2x more internet data and storage.',
                              value: storage.losslessAudio,
                              onChanged: storage.setLosslessAudio,
                            ),
                            if (downloads.supportsOfflineStorage) ...[
                              const Divider(height: 1, indent: 56),
                              _SwitchRow(
                                icon: Icons.wifi_rounded,
                                title: isAr
                                    ? 'التحميل عبر الواي فاي فقط'
                                    : 'Wi-Fi Only Downloads',
                                subtitle: isAr
                                    ? 'إيقاف التحميل على بيانات الهاتف'
                                    : 'Pause downloads on cellular data',
                                value: storage.wifiOnlyDownloads,
                                onChanged: storage.setWifiOnlyDownloads,
                              ),
                              const Divider(height: 1, indent: 56),
                              Padding(
                                padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        const _LeadingIcon(icon: Icons.storage_rounded),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                isAr ? 'التخزين' : 'Storage',
                                                style:
                                                    Theme.of(context).textTheme.titleSmall,
                                              ),
                                              const SizedBox(height: 2),
                                              Text(
                                                '${isAr ? 'الكاش' : 'Cache'}: ${_fmtSize(_cacheBytes, isAr: isAr)} · '
                                                '${isAr ? 'المحفوظ' : 'Offline'}: ${_fmtSize(_offlineBytes, isAr: isAr)}',
                                                style:
                                                    Theme.of(context).textTheme.bodySmall,
                                              ),
                                            ],
                                          ),
                                        ),
                                        TextButton(
                                          onPressed: () async {
                                            final confirmed = await showDialog<bool>(
                                              context: context,
                                              builder: (ctx) => AlertDialog(
                                                title: Text(
                                                  isAr
                                                      ? 'مسح الذاكرة المؤقتة؟'
                                                      : 'Clear Stream Cache?',
                                                ),
                                                content: Text(
                                                  isAr
                                                      ? 'سيتم مسح ملفات البث المؤقتة فقط (${_fmtSize(_cacheBytes, isAr: true)}) لتوفير المساحة.\n\nالسور التي حمّلتها يدوياً (${_fmtSize(_offlineBytes, isAr: true)}) ستبقى محفوظة ولن تُحذف.'
                                                      : 'This clears temporary streamed audio (${_fmtSize(_cacheBytes, isAr: false)}) to free up space.\n\nSurahs you manually downloaded offline (${_fmtSize(_offlineBytes, isAr: false)}) will stay safe and will not be deleted.',
                                                ),
                                                actions: [
                                                  TextButton(
                                                    onPressed: () =>
                                                        Navigator.pop(ctx, false),
                                                    child: Text(isAr ? 'إلغاء' : 'Cancel'),
                                                  ),
                                                  FilledButton(
                                                    onPressed: () =>
                                                        Navigator.pop(ctx, true),
                                                    child: Text(
                                                      isAr ? 'مسح الكاش' : 'Clear Cache',
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            );
                                            if (confirmed == true) {
                                              await downloads.clearStreamCache();
                                              await _refreshStorage();
                                            }
                                          },
                                          child: Text(isAr ? 'مسح' : 'Clear'),
                                        ),
                                      ],
                                    ),

                                  ],
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _SectionLabel extends StatelessWidget {
  final String text;
  const _SectionLabel(this.text);

  @override
  Widget build(BuildContext context) {
    final isRtl = Directionality.of(context) == TextDirection.rtl;
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 6),
      child: Text(
        text,
        style: TextStyle(
          fontSize: isRtl ? 12.5 : 11.5,
          fontWeight: FontWeight.w700,
          letterSpacing: isRtl ? 0 : 0.8,
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

class _SettingsCard extends StatelessWidget {
  final List<Widget> children;
  const _SettingsCard({required this.children});

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainer,
        borderRadius: BorderRadius.circular(18),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: children,
      ),
    );
  }
}

class _LeadingIcon extends StatelessWidget {
  final IconData icon;
  const _LeadingIcon({required this.icon});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: 32,
      height: 32,
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHigh,
        borderRadius: BorderRadius.circular(9),
      ),
      child: Icon(icon, size: 17, color: scheme.onSurface),
    );
  }
}

class _DualPillToggle<T> extends StatelessWidget {
  final T selected;
  final (T, String) left;
  final (T, String) right;
  final ValueChanged<T> onSelected;

  const _DualPillToggle({
    required this.selected,
    required this.left,
    required this.right,
    required this.onSelected,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    Widget item((T, String) entry) {
      final active = selected == entry.$1;
      return GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: () => onSelected(entry.$1),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 160),
          curve: Curves.easeOutCubic,
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6.5),
          decoration: BoxDecoration(
            color: active ? scheme.onSurface : Colors.transparent,
            borderRadius: BorderRadius.circular(99),
          ),
          child: Text(
            entry.$2,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: active ? scheme.surface : scheme.onSurfaceVariant,
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHigh,
        borderRadius: BorderRadius.circular(99),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [item(left), item(right)],
      ),
    );
  }
}

class _SwitchRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String? subtitle;
  final bool value;
  final ValueChanged<bool> onChanged;

  const _SwitchRow({
    required this.icon,
    required this.title,
    this.subtitle,
    required this.value,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 10, 12, 10),
      child: Row(
        children: [
          _LeadingIcon(icon: icon),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Theme.of(context).textTheme.titleSmall),
                if (subtitle != null) ...[
                  const SizedBox(height: 1),
                  Text(subtitle!, style: Theme.of(context).textTheme.bodySmall),
                ],
              ],
            ),
          ),
          Switch.adaptive(value: value, onChanged: onChanged),
        ],
      ),
    );
  }
}
