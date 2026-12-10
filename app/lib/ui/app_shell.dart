import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../app/app_services.dart';
import '../core/l10n.dart';
import '../core/models.dart';
import 'screens/by_surah_view.dart';
import 'screens/library_view.dart';
import 'screens/reciters_view.dart';
import 'screens/surahs_view.dart';
import 'player/player_bar.dart';
import 'sheets/settings_sheet.dart';

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _tabIndex = 0; // 0 = Reciters, 1 = By Surah, 2 = Library
  final Set<int> _visitedTabs = <int>{0};
  Reciter? _selectedReciter;
  ValueNotifier<int>? _errorNotifier;
  bool _checkedWelcome = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final nextNotifier = ServicesScope.of(context).audio.playbackErrorListenable;
    if (!identical(_errorNotifier, nextNotifier)) {
      _errorNotifier?.removeListener(_onPlaybackError);
      _errorNotifier = nextNotifier;
      _errorNotifier!.addListener(_onPlaybackError);
    }
    if (!_checkedWelcome) {
      _checkedWelcome = true;
      WidgetsBinding.instance.addPostFrameCallback((_) => _maybeShowWelcome());
    }
  }

  Future<void> _maybeShowWelcome() async {
    if (!mounted) return;
    final services = ServicesScope.of(context);
    if (services.storage.hasSeenWelcome || !services.downloads.supportsOfflineStorage) {
      return;
    }
    await services.storage.markWelcomeSeen();
    if (!mounted) return;

    final isAr = services.storage.lang == AppLang.ar;
    final scheme = Theme.of(context).colorScheme;
    final size = MediaQuery.sizeOf(context);

    await showDialog<void>(
      context: context,
      builder: (ctx) => Directionality(
        textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
        child: Dialog(
          backgroundColor: scheme.surface,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          insetPadding: const EdgeInsets.symmetric(horizontal: 24, vertical: 24),
          child: ConstrainedBox(
            constraints: BoxConstraints(
              maxWidth: 380,
              maxHeight: size.height * 0.60,
            ),
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(22, 24, 22, 20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 54,
                      height: 54,
                      decoration: BoxDecoration(
                        color: scheme.primaryContainer,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        Icons.offline_pin_rounded,
                        size: 28,
                        color: scheme.onPrimaryContainer,
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  Text(
                    isAr ? 'أهلاً بك في استمع للقرآن' : 'Welcome to Listen2Quran',
                    textAlign: TextAlign.center,
                    style: Theme.of(ctx).textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: scheme.surfaceContainer,
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      children: [
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.cloud_done_rounded,
                              size: 20,
                              color: scheme.primary,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                isAr
                                    ? 'تعمل التلاوات بالإنترنت في كل مرة ما لم تقم بتحميل السورة للاستماع إليها بدون إنترنت.'
                                    : 'Streaming uses internet every time unless you download a surah for offline listening.',
                                style: Theme.of(ctx).textTheme.bodyMedium?.copyWith(
                                      height: 1.45,
                                    ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.download_for_offline_rounded,
                              size: 20,
                              color: scheme.primary,
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                isAr
                                    ? 'ويمكنك أيضاً تحميل قارئك المفضل كاملاً للاستماع في أي وقت.'
                                    : 'You can also download any reciter in full to listen anytime.',
                                style: Theme.of(ctx).textTheme.bodyMedium?.copyWith(
                                      height: 1.45,
                                    ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 13),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(14),
                      ),
                    ),
                    onPressed: () => Navigator.of(ctx).pop(),
                    child: Text(
                      isAr ? 'ابدأ الاستماع' : 'Start Listening',
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  void _onPlaybackError() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final isAr = ServicesScope.of(context).storage.lang == AppLang.ar;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(
            duration: const Duration(seconds: 3),
            content: Text(
              isAr
                  ? 'تعذر التشغيل — تحقق من الإنترنت أو شغّل سورة محمّلة'
                  : 'No internet connection — try playing a downloaded surah',
            ),
          ),
        );
    });
  }

  @override
  void dispose() {
    _errorNotifier?.removeListener(_onPlaybackError);
    super.dispose();
  }

  bool _isTypingInTextField() {
    final ctx = FocusManager.instance.primaryFocus?.context;
    if (ctx == null) return false;
    if (ctx.widget is EditableText) return true;
    return ctx.findAncestorWidgetOfExactType<EditableText>() != null;
  }

  @override
  Widget build(BuildContext context) {
    final services = ServicesScope.of(context);
    final storage = services.storage;
    final audio = services.audio;

    final lang = storage.lang;
    final l10n = AppStrings(lang);
    final isAr = l10n.isAr;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final scheme = Theme.of(context).colorScheme;

    final Widget recitersTab = _selectedReciter == null
        ? RecitersView(
            key: const ValueKey('tab_reciters'),
            onSelectReciter: (r) => setState(() => _selectedReciter = r),
            onOpenSettings: () => showAppSettings(context),
          )
        : SurahsView(
            key: ValueKey('reciter_${_selectedReciter!.slug}'),
            reciter: _selectedReciter!,
            onBack: () => setState(() => _selectedReciter = null),
          );

    final Widget bodyContent = IndexedStack(
      index: _tabIndex,
      children: [
        recitersTab,
        _visitedTabs.contains(1)
            ? const BySurahView(key: ValueKey('tab_surah'))
            : const SizedBox.shrink(),
        _visitedTabs.contains(2)
            ? const LibraryView(key: ValueKey('tab_library'))
            : const SizedBox.shrink(),
      ],
    );

        final canExitApp = _tabIndex == 0 && _selectedReciter == null;
        final overlayStyle = SystemUiOverlayStyle(
          statusBarColor: Colors.transparent,
          statusBarIconBrightness: isDark ? Brightness.light : Brightness.dark,
          statusBarBrightness: isDark ? Brightness.dark : Brightness.light,
          systemNavigationBarColor: Colors.transparent,
          systemNavigationBarDividerColor: Colors.transparent,
          systemNavigationBarContrastEnforced: false,
          systemNavigationBarIconBrightness:
              isDark ? Brightness.light : Brightness.dark,
        );

        final navItems = <(IconData, IconData, String)>[
          (Icons.graphic_eq_rounded, Icons.graphic_eq_rounded, l10n.reciters),
          (Icons.auto_stories_outlined, Icons.auto_stories_rounded, l10n.bySurah),
          (Icons.bookmarks_outlined, Icons.bookmarks_rounded, l10n.library),
        ];

        return AnnotatedRegion<SystemUiOverlayStyle>(
          value: overlayStyle,
          child: PopScope(
            canPop: canExitApp,
            onPopInvokedWithResult: (didPop, _) {
              if (didPop) return;
              if (_tabIndex == 0 && _selectedReciter != null) {
                setState(() => _selectedReciter = null);
              } else if (_tabIndex != 0) {
                setState(() => _tabIndex = 0);
              }
            },
            child: Focus(
              autofocus: true,
              onKeyEvent: (node, event) {
                if (event is! KeyDownEvent || _isTypingInTextField()) {
                  return KeyEventResult.ignored;
                }
                final key = event.logicalKey;
                if (key == LogicalKeyboardKey.space) {
                  audio.togglePlayPause();
                  return KeyEventResult.handled;
                }
                if (key == LogicalKeyboardKey.arrowRight) {
                  audio.skipBy(const Duration(seconds: 10));
                  return KeyEventResult.handled;
                }
                if (key == LogicalKeyboardKey.arrowLeft) {
                  audio.skipBy(const Duration(seconds: -10));
                  return KeyEventResult.handled;
                }
                if (key == LogicalKeyboardKey.keyM) {
                  audio.toggleMute();
                  return KeyEventResult.handled;
                }
                if (key == LogicalKeyboardKey.keyN) {
                  audio.next();
                  return KeyEventResult.handled;
                }
                if (key == LogicalKeyboardKey.keyP) {
                  audio.previous();
                  return KeyEventResult.handled;
                }
                return KeyEventResult.ignored;
              },
              child: LayoutBuilder(
                    builder: (context, constraints) {
                      final isWide = constraints.maxWidth >= 820;

                      final animatedPage = bodyContent;

                      if (isWide) {
                        return Scaffold(
                          body: Row(
                            children: [
                              Container(
                                width: 224,
                                decoration: BoxDecoration(
                                  color: scheme.surfaceContainerLow,
                                  border: BorderDirectional(
                                    end: BorderSide(
                                      color: scheme.outlineVariant,
                                      width: 0.8,
                                    ),
                                  ),
                                ),
                                child: SafeArea(
                                  child: Padding(
                                    padding: const EdgeInsets.fromLTRB(14, 18, 14, 16),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Padding(
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 10,
                                            vertical: 6,
                                          ),
                                          child: Row(
                                            children: [
                                              ClipRRect(
                                                borderRadius: BorderRadius.circular(9),
                                                child: Image.asset(
                                                  'assets/app_icon.png',
                                                  filterQuality: FilterQuality.high,
                                                  isAntiAlias: true,
                                                  width: 28,
                                                  height: 28,
                                                  cacheWidth: 112,
                                                ),
                                              ),
                                              const SizedBox(width: 10),
                                              Text(
                                                isAr ? 'استمع للقرآن' : 'Listen2Quran',
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .titleMedium
                                                    ?.copyWith(fontWeight: FontWeight.w800),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(height: 20),
                                        for (int i = 0; i < navItems.length; i++)
                                          _SidebarItem(
                                            icon: _tabIndex == i
                                                ? navItems[i].$2
                                                : navItems[i].$1,
                                            label: navItems[i].$3,
                                            selected: _tabIndex == i,
                                            onTap: () => setState(() {
                                              _tabIndex = i;
                                              _visitedTabs.add(i);
                                              if (i == 0) _selectedReciter = null;
                                            }),
                                          ),
                                        const Spacer(),
                                        _SidebarItem(
                                          icon: Icons.tune_rounded,
                                          label: isAr ? 'الإعدادات' : 'Settings',
                                          selected: false,
                                          onTap: () => showAppSettings(context),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              Expanded(
                                child: Stack(
                                  children: [
                                    Positioned.fill(child: animatedPage),
                                    const Positioned(
                                      left: 0,
                                      right: 0,
                                      bottom: 6,
                                      child: PlayerBar(),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        );
                      }

                      // Mobile-first layout: floating glass player + floating pill bottom bar
                      return Scaffold(
                        resizeToAvoidBottomInset: false,
                        body: Stack(
                          children: [
                            Positioned.fill(
                              child: SafeArea(
                                bottom: false,
                                minimum: EdgeInsets.only(
                                  top: MediaQuery.viewPaddingOf(context).top,
                                  left: MediaQuery.viewPaddingOf(context).left,
                                  right: MediaQuery.viewPaddingOf(context).right,
                                ),
                                child: animatedPage,
                              ),
                            ),
                            Positioned(
                              left: 0,
                              right: 0,
                              bottom: 0,
                              child: SafeArea(
                                top: false,
                                maintainBottomViewPadding: true,
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    const PlayerBar(),
                                    Padding(
                                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                                      child: Container(
                                        height: 60,
                                        padding: const EdgeInsets.all(6),
                                        decoration: BoxDecoration(
                                          color: isDark
                                              ? const Color(0xFF141418)
                                              : const Color(0xFFFFFFFF),
                                          borderRadius: BorderRadius.circular(32),
                                          border: Border.all(
                                            color: scheme.outlineVariant,
                                            width: 0.9,
                                          ),
                                          boxShadow: [
                                            BoxShadow(
                                              color: Colors.black.withValues(
                                                alpha: isDark ? 0.42 : 0.10,
                                              ),
                                              blurRadius: 14,
                                              offset: const Offset(0, 5),
                                            ),
                                          ],
                                        ),
                                        child: Row(
                                          children: [
                                            for (int i = 0; i < navItems.length; i++)
                                              Expanded(
                                                child: _FloatingNavPillItem(
                                                  icon: _tabIndex == i
                                                      ? navItems[i].$2
                                                      : navItems[i].$1,
                                                  label: navItems[i].$3,
                                                  selected: _tabIndex == i,
                                                  onTap: () => setState(() {
                                                    _tabIndex = i;
                                                    _visitedTabs.add(i);
                                                    if (i == 0) {
                                                      _selectedReciter = null;
                                                    }
                                                  }),
                                                ),
                                              ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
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
  }
}

class _FloatingNavPillItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _FloatingNavPillItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: onTap,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 190),
        curve: Curves.easeOutCubic,
        height: double.infinity,
        decoration: BoxDecoration(
          color: selected ? scheme.onSurface : Colors.transparent,
          borderRadius: BorderRadius.circular(26),
        ),
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 20,
              color: selected ? scheme.surface : scheme.onSurfaceVariant,
            ),
            Flexible(
              child: AnimatedSize(
                duration: const Duration(milliseconds: 190),
                curve: Curves.easeOutCubic,
                child: selected
                    ? Padding(
                        padding: const EdgeInsetsDirectional.only(start: 6),
                        child: Text(
                          label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: scheme.surface,
                          ),
                        ),
                      )
                    : const SizedBox.shrink(),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SidebarItem extends StatelessWidget {
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _SidebarItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Material(
        color: selected ? scheme.primaryContainer : Colors.transparent,
        borderRadius: BorderRadius.circular(12),
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 11),
            child: Row(
              children: [
                Icon(
                  icon,
                  size: 20,
                  color: selected ? scheme.primary : scheme.onSurfaceVariant,
                ),
                const SizedBox(width: 12),
                Text(
                  label,
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(
                        color: selected ? scheme.primary : scheme.onSurface,
                        fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
