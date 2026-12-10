import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:just_audio_media_kit/just_audio_media_kit.dart';
import 'app/app_services.dart';
import 'core/models.dart';
import 'ui/app_shell.dart';
import 'ui/theme.dart';

Timer? _fullscreenRestoreTimer;

void _applyMobileFullScreen() {
  if (!kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS)) {
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  }
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  _applyMobileFullScreen();
  if (!kIsWeb &&
      (defaultTargetPlatform == TargetPlatform.android ||
          defaultTargetPlatform == TargetPlatform.iOS)) {
    SystemChrome.setSystemUIChangeCallback((systemOverlaysAreVisible) async {
      if (systemOverlaysAreVisible) {
        _fullscreenRestoreTimer?.cancel();
        _fullscreenRestoreTimer = Timer(
          const Duration(milliseconds: 1800),
          _applyMobileFullScreen,
        );
      }
    });
  }
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.windows) {
    JustAudioMediaKit.title = 'Listen2Quran';
    JustAudioMediaKit.pitch = false;
    JustAudioMediaKit.bufferSize = 4 * 1024 * 1024;
    JustAudioMediaKit.ensureInitialized(
      windows: true,
      linux: false,
      android: false,
      iOS: false,
      macOS: false,
    );
  }
  final services = await AppServices.create();
  runApp(Listen2QuranApp(services: services));
}

class Listen2QuranApp extends StatefulWidget {
  final AppServices services;

  const Listen2QuranApp({super.key, required this.services});

  @override
  State<Listen2QuranApp> createState() => _Listen2QuranAppState();
}

class _Listen2QuranAppState extends State<Listen2QuranApp>
    with WidgetsBindingObserver {
  late AppThemeMode _themeMode;
  late AppLang _lang;

  @override
  void initState() {
    super.initState();
    _themeMode = widget.services.storage.themeMode;
    _lang = widget.services.storage.lang;
    AppTheme.loadCustomPalettes(widget.services.storage.reciterColorOverrides);
    widget.services.storage.addListener(_onStorageChanged);
    WidgetsBinding.instance.addObserver(this);
  }

  void _onStorageChanged() {
    final nextTheme = widget.services.storage.themeMode;
    final nextLang = widget.services.storage.lang;
    if (nextTheme != _themeMode || nextLang != _lang) {
      setState(() {
        _themeMode = nextTheme;
        _lang = nextLang;
      });
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _applyMobileFullScreen();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.detached) {
      widget.services.audio.persistNow();
    }
  }

  @override
  void dispose() {
    _fullscreenRestoreTimer?.cancel();
    _fullscreenRestoreTimer = null;
    widget.services.storage.removeListener(_onStorageChanged);
    WidgetsBinding.instance.removeObserver(this);
    widget.services.audio.persistNow();
    widget.services.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isBlack = _themeMode == AppThemeMode.black;
    final isAr = _lang == AppLang.ar;
    return ServicesScope(
      services: widget.services,
      child: MaterialApp(
        title: isAr ? 'استمع للقرآن' : 'Listen2Quran',
        debugShowCheckedModeBanner: false,
        scrollBehavior: const _SmoothScrollBehavior(),
        theme: AppTheme.light(isAr: isAr),
        darkTheme: AppTheme.dark(isAr: isAr),
        themeMode: isBlack ? ThemeMode.dark : ThemeMode.light,
        builder: (context, child) => Directionality(
          textDirection: isAr ? TextDirection.rtl : TextDirection.ltr,
          child: child ?? const SizedBox.shrink(),
        ),
        home: const AppShell(),
      ),
    );
  }
}

/// Cushioned, eye-comfort global scroll physics across Android, iOS, Windows, and Web:
/// - Smooth BouncingScrollPhysics (normal deceleration) without harsh edge clamp/stretch glow.
class _SmoothScrollBehavior extends MaterialScrollBehavior {
  const _SmoothScrollBehavior();

  @override
  Set<PointerDeviceKind> get dragDevices => const {
        PointerDeviceKind.touch,
        PointerDeviceKind.mouse,
        PointerDeviceKind.trackpad,
        PointerDeviceKind.stylus,
      };

  @override
  ScrollPhysics getScrollPhysics(BuildContext context) =>
      const BouncingScrollPhysics(decelerationRate: ScrollDecelerationRate.normal);

  @override
  Widget buildOverscrollIndicator(
    BuildContext context,
    Widget child,
    ScrollableDetails details,
  ) =>
      child;
}
