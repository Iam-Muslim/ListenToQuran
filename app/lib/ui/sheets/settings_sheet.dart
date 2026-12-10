import 'dart:async';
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

class SettingsSheet extends StatelessWidget {
  final bool isDialog;

  const SettingsSheet({super.key, this.isDialog = false});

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
                if (!isDialog) ...[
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
                        if (downloads.supportsOfflineStorage) ...[
                          _SectionLabel(
                            isAr ? 'التحميل' : 'DOWNLOADS',
                          ),
                          const SizedBox(height: 8),
                          _SettingsCard(
                            children: [
                              _SwitchRow(
                                icon: Icons.wifi_rounded,
                                title: isAr
                                    ? 'التحميل عبر الواي فاي فقط'
                                    : 'Wi-Fi Only Downloads',
                                subtitle: isAr
                                    ? 'إيقاف التحميل على بيانات الهاتف'
                                    : 'Pause downloads on cellular data',
                                value: storage.wifiOnlyDownloads,
                                onChanged: (v) async {
                                  await storage.setWifiOnlyDownloads(v);
                                  if (!v) {
                                    unawaited(downloads.resumePendingBatchIfAny());
                                  }
                                },
                              ),
                            ],
                          ),
                          const SizedBox(height: 22),
                          _SectionLabel(
                            isAr ? 'التخزين والذاكرة المؤقتة' : 'STORAGE & CACHE',
                          ),
                          const SizedBox(height: 8),
                          _StorageManagerCard(isAr: isAr),
                        ],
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

class _StorageManagerCard extends StatefulWidget {
  final bool isAr;
  const _StorageManagerCard({required this.isAr});

  @override
  State<_StorageManagerCard> createState() => _StorageManagerCardState();
}

class _StorageManagerCardState extends State<_StorageManagerCard> {
  Future<(int, int)>? _sizesFuture;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _sizesFuture ??= _loadSizes();
  }

  Future<(int, int)> _loadSizes() async {
    final downloads = ServicesScope.of(context).downloads;
    final res = await Future.wait<int>([
      downloads.getOfflineBytes(),
      downloads.getTimingCacheBytes(),
    ]);
    return (res[0], res[1]);
  }

  void _refresh() {
    if (!mounted) return;
    setState(() {
      _sizesFuture = _loadSizes();
    });
  }

  static String _formatBytes(int bytes) {
    if (bytes <= 0) return '0 MB';
    const kb = 1024;
    const mb = kb * 1024;
    const gb = mb * 1024;
    if (bytes >= gb) return '${(bytes / gb).toStringAsFixed(2)} GB';
    if (bytes >= mb) return '${(bytes / mb).toStringAsFixed(1)} MB';
    return '${(bytes / kb).toStringAsFixed(0)} KB';
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final downloads = services.downloads;
    final isAr = widget.isAr;
    final scheme = Theme.of(context).colorScheme;

    return FutureBuilder<(int, int)>(
      future: _sizesFuture,
      builder: (context, snap) {
        final offlineBytes = snap.data?.$1 ?? 0;
        final cacheBytes = snap.data?.$2 ?? 0;
        final count = downloads.totalDownloadedCount;

        return _SettingsCard(
          children: [
            ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              leading: const _LeadingIcon(icon: Icons.offline_pin_rounded),
              title: Text(
                isAr ? 'التلاوات المحمّلة' : 'Offline Audio',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              subtitle: Text(
                isAr
                    ? '$count سورة · ${_formatBytes(offlineBytes)}'
                    : '$count surahs · ${_formatBytes(offlineBytes)}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
              trailing: (count > 0 || offlineBytes > 0)
                  ? TextButton(
                      onPressed: () async {
                        final confirmed = await showDialog<bool>(
                          context: context,
                          builder: (ctx) => AlertDialog(
                            title: Text(
                              isAr ? 'حذف جميع التحميلات؟' : 'Clear All Downloads?',
                            ),
                            content: Text(
                              isAr
                                  ? 'سيتم حذف $count سورة محمّلة (${_formatBytes(offlineBytes)}) من جهازك.'
                                  : 'This will remove $count downloaded surahs (${_formatBytes(offlineBytes)}) from your device.',
                            ),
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
                                child: Text(isAr ? 'حذف الكل' : 'Clear All'),
                              ),
                            ],
                          ),
                        );
                        if (confirmed == true) {
                          await downloads.deleteAllDownloads();
                          _refresh();
                        }
                      },
                      child: Text(
                        isAr ? 'مسح' : 'Clear',
                        style: TextStyle(color: scheme.error),
                      ),
                    )
                  : null,
            ),
            const Divider(height: 1, indent: 56),
            ListTile(
              contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
              leading: const _LeadingIcon(icon: Icons.cleaning_services_rounded),
              title: Text(
                isAr ? 'الذاكرة المؤقتة (النصوص والبيانات)' : 'API & Timing Cache',
                style: Theme.of(context).textTheme.titleSmall,
              ),
              subtitle: Text(
                _formatBytes(cacheBytes),
                style: Theme.of(context).textTheme.bodySmall,
              ),
              trailing: TextButton(
                onPressed: () async {
                  await downloads.clearTimingCache();
                  services.timing.clearMemoryCache();
                  await services.storage.clearCachedApiJson();
                  services.api.clearMemoryCache();
                  _refresh();
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(
                        duration: const Duration(seconds: 2),
                        content: Text(
                          isAr ? 'تم مسح الذاكرة المؤقتة' : 'Cache cleared',
                        ),
                      ),
                    );
                  }
                },
                child: Text(isAr ? 'مسح' : 'Clear'),
              ),
            ),
          ],
        );
      },
    );
  }
}
