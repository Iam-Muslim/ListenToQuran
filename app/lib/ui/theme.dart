import 'package:flutter/material.dart';

class AppTheme {
  static ThemeData? _cachedLightEn;
  static ThemeData? _cachedLightAr;
  static ThemeData? _cachedDarkEn;
  static ThemeData? _cachedDarkAr;

  static const goldLight = Color(0xFFB08432);
  static const goldDark = Color(0xFFE5C16C);

  // Warm Eye-Comfort Paper Light & Low-Glare Charcoal Dark
  static const lightBg = Color(0xFFF8F6F1);
  static const lightSurface = Color(0xFFF0EDE6);
  static const lightSurfaceAlt = Color(0xFFE7E3DA);
  static const lightText = Color(0xFF1A1917);
  static const lightMuted = Color(0xFF635F58);
  static const lightHairline = Color(0x16000000);

  static const darkBg = Color(0xFF0A0B0D);
  static const darkSurface = Color(0xFF141518);
  static const darkSurfaceAlt = Color(0xFF1E2025);
  static const darkText = Color(0xFFEDEAE2);
  static const darkMuted = Color(0xFF9C9990);
  static const darkHairline = Color(0x17FFFFFF);

  static const _smoothPageTransitions = PageTransitionsTheme(
    builders: {
      TargetPlatform.android: _SmoothPageTransitionsBuilder(),
      TargetPlatform.iOS: _SmoothPageTransitionsBuilder(),
      TargetPlatform.macOS: _SmoothPageTransitionsBuilder(),
      TargetPlatform.windows: _SmoothPageTransitionsBuilder(),
      TargetPlatform.linux: _SmoothPageTransitionsBuilder(),
    },
  );

  /// 16 maximally distinct golden-angle (137.5°) jewel-tone gradients so adjacent reciter cards
  /// always contrast sharply while staying rich and eye-comfortable.
  static const reciterPalettes = <(Color, Color)>[
    (Color(0xFF1A795C), Color(0xFF0B2C22)), // 0: Emerald (162°)
    (Color(0xFF781A79), Color(0xFF2C0B2C)), // 1: Royal Orchid (300°)
    (Color(0xFF5E791A), Color(0xFF232C0B)), // 2: Olive Gold (77°)
    (Color(0xFF1A4279), Color(0xFF0B192C)), // 3: Ocean Sapphire (215°)
    (Color(0xFF791A27), Color(0xFF2C0B10)), // 4: Deep Ruby (352°)
    (Color(0xFF1A7929), Color(0xFF0B2C10)), // 5: Forest Green (130°)
    (Color(0xFF451A79), Color(0xFF1A0B2C)), // 6: Imperial Violet (267°)
    (Color(0xFF79601A), Color(0xFF2C230B)), // 7: Warm Amber (45°)
    (Color(0xFF1A7679), Color(0xFF0B2B2C)), // 8: Deep Cyan Teal (182°)
    (Color(0xFF791A5A), Color(0xFF2C0B21)), // 9: Magenta Berry (320°)
    (Color(0xFF3E791A), Color(0xFF182C0B)), // 10: Moss Jade (97°)
    (Color(0xFF1A2379), Color(0xFF0B0E2C)), // 11: Midnight Cobalt (235°)
    (Color(0xFF792D1A), Color(0xFF2C120B)), // 12: Warm Terracotta (12°)
    (Color(0xFF1A7949), Color(0xFF0B2C1B)), // 13: Mint Pine (150°)
    (Color(0xFF641A79), Color(0xFF250B2C)), // 14: Amethyst Purple (287°)
    (Color(0xFF71791A), Color(0xFF292C0B)), // 15: Antique Ochre (65°)
  ];

  static final Map<String, int> _slugPaletteIndex = {};
  static final Map<String, int> _customPaletteOverrides = {};

  /// Loads persisted user-chosen reciter colors on startup.
  static void loadCustomPalettes(Map<String, int> overrides) {
    _customPaletteOverrides
      ..clear()
      ..addAll(overrides);
  }

  /// Registers live API reciter order (zero hardcoding) so every reciter gets a unique,
  /// non-repeating golden-angle palette consistent across Home, Surahs, and Now Playing.
  static void registerReciterOrder(List<String> slugs) {
    for (int i = 0; i < slugs.length; i++) {
      _slugPaletteIndex.putIfAbsent(slugs[i], () => i % reciterPalettes.length);
    }
  }

  static int paletteIndexForSlug(String slug) {
    final custom = _customPaletteOverrides[slug];
    if (custom != null) return custom % reciterPalettes.length;
    final mapped = _slugPaletteIndex[slug];
    if (mapped != null) return mapped % reciterPalettes.length;
    int hash = 0x811c9dc5;
    for (final unit in slug.codeUnits) {
      hash ^= unit;
      hash = (hash * 0x01000193) & 0x7fffffff;
    }
    return hash % reciterPalettes.length;
  }

  /// Advances the reciter's palette by 1 across all 16 palettes and returns the new index.
  static int cyclePaletteForSlug(String slug) {
    final next = (paletteIndexForSlug(slug) + 1) % reciterPalettes.length;
    _customPaletteOverrides[slug] = next;
    return next;
  }

  static (Color, Color) paletteForSlug(String slug) =>
      reciterPalettes[paletteIndexForSlug(slug)];

  /// Native bundled official KFGQPC Uthmanic Hafs v18 font (0 ms engine lookup, zero diacritic collision).
  static TextStyle arabicCalligraphy({
    required double fontSize,
    Color? color,
    FontWeight fontWeight = FontWeight.w400,
    double? height,
  }) {
    return TextStyle(
      fontFamily: 'UthmanicHafs',
      fontSize: fontSize,
      color: color,
      fontWeight: FontWeight.w400,
      letterSpacing: 0,
      height: height,
    );
  }

  static TextTheme _buildTextTheme(Color primary, Color muted, {required bool isAr}) {
    final base = TextTheme(
      headlineLarge: TextStyle(
        fontSize: isAr ? 28 : 30,
        fontWeight: FontWeight.w700,
        letterSpacing: isAr ? 0 : -0.6,
        height: isAr ? 1.38 : 1.15,
        color: primary,
      ),
      headlineSmall: TextStyle(
        fontSize: isAr ? 21 : 22,
        fontWeight: FontWeight.w700,
        letterSpacing: isAr ? 0 : -0.4,
        height: isAr ? 1.38 : 1.2,
        color: primary,
      ),
      titleLarge: TextStyle(
        fontSize: 19,
        fontWeight: FontWeight.w700,
        letterSpacing: isAr ? 0 : -0.3,
        height: isAr ? 1.4 : 1.25,
        color: primary,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w600,
        letterSpacing: isAr ? 0 : -0.15,
        height: isAr ? 1.42 : 1.3,
        color: primary,
      ),
      titleSmall: TextStyle(
        fontSize: 14.5,
        fontWeight: FontWeight.w600,
        letterSpacing: 0,
        height: isAr ? 1.42 : 1.3,
        color: primary,
      ),
      bodyLarge: TextStyle(
        fontSize: 15,
        fontWeight: FontWeight.w400,
        letterSpacing: 0,
        height: isAr ? 1.5 : 1.4,
        color: primary,
      ),
      bodyMedium: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w400,
        letterSpacing: 0,
        height: isAr ? 1.5 : 1.4,
        color: primary,
      ),
      bodySmall: TextStyle(
        fontSize: 12.5,
        fontWeight: FontWeight.w400,
        letterSpacing: 0,
        height: isAr ? 1.45 : 1.35,
        color: muted,
      ),
      labelLarge: TextStyle(
        fontSize: 13.5,
        fontWeight: FontWeight.w600,
        letterSpacing: 0,
        height: isAr ? 1.35 : 1.25,
        color: primary,
      ),
      labelSmall: TextStyle(
        fontSize: 11.5,
        fontWeight: FontWeight.w500,
        letterSpacing: 0,
        height: isAr ? 1.35 : 1.25,
        color: muted,
      ),
    );
    return base;
  }

  static ThemeData light({bool isAr = false}) {
    final cached = isAr ? _cachedLightAr : _cachedLightEn;
    if (cached != null) return cached;
    const scheme = ColorScheme.light(
      primary: goldLight,
      onPrimary: Colors.white,
      primaryContainer: Color(0x1FB08432),
      onPrimaryContainer: goldLight,
      secondary: Color(0xFF1C1C22),
      onSecondary: Colors.white,
      surface: lightBg,
      onSurface: lightText,
      onSurfaceVariant: lightMuted,
      surfaceContainerLowest: lightBg,
      surfaceContainerLow: Color(0xFFFAFAFC),
      surfaceContainer: lightSurface,
      surfaceContainerHigh: lightSurfaceAlt,
      surfaceContainerHighest: Color(0xFFE2E2E8),
      outline: Color(0x26000000),
      outlineVariant: lightHairline,
      error: Color(0xFFD9383A),
      onError: Colors.white,
    );

    final built = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      fontFamily: 'IBMPlexSansArabic',
      colorScheme: scheme,
      scaffoldBackgroundColor: lightBg,
      textTheme: _buildTextTheme(lightText, lightMuted, isAr: isAr),
      splashFactory: InkRipple.splashFactory,
      pageTransitionsTheme: _smoothPageTransitions,
      dividerTheme: const DividerThemeData(
        color: lightHairline,
        thickness: 0.8,
        space: 1,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: lightBg,
        foregroundColor: lightText,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: lightSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: lightBg,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: lightBg,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: lightText,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          shape: const StadiumBorder(),
        ),
      ),
      sliderTheme: const SliderThemeData(
        trackHeight: 3.5,
        activeTrackColor: lightText,
        inactiveTrackColor: Color(0x1F000000),
        thumbColor: lightText,
        thumbShape: RoundSliderThumbShape(enabledThumbRadius: 5.5),
        overlayShape: RoundSliderOverlayShape(overlayRadius: 14),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: lightText,
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 13.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
    if (isAr) {
      _cachedLightAr = built;
    } else {
      _cachedLightEn = built;
    }
    return built;
  }

  static ThemeData dark({bool isAr = false}) {
    final cached = isAr ? _cachedDarkAr : _cachedDarkEn;
    if (cached != null) return cached;
    const scheme = ColorScheme.dark(
      primary: goldDark,
      onPrimary: Color(0xFF14110A),
      primaryContainer: Color(0x26E5C16C),
      onPrimaryContainer: goldDark,
      secondary: Color(0xFFF5F5F7),
      onSecondary: Color(0xFF000000),
      surface: darkBg,
      onSurface: darkText,
      onSurfaceVariant: darkMuted,
      surfaceContainerLowest: Color(0xFF000000),
      surfaceContainerLow: Color(0xFF0A0A0D),
      surfaceContainer: darkSurface,
      surfaceContainerHigh: darkSurfaceAlt,
      surfaceContainerHighest: Color(0xFF282830),
      outline: Color(0x2EFFFFFF),
      outlineVariant: darkHairline,
      error: Color(0xFFFF6B6B),
      onError: Color(0xFF1A0808),
    );

    final built = ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      fontFamily: 'IBMPlexSansArabic',
      colorScheme: scheme,
      scaffoldBackgroundColor: darkBg,
      textTheme: _buildTextTheme(darkText, darkMuted, isAr: isAr),
      splashFactory: InkRipple.splashFactory,
      pageTransitionsTheme: _smoothPageTransitions,
      dividerTheme: const DividerThemeData(
        color: darkHairline,
        thickness: 0.8,
        space: 1,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: darkBg,
        foregroundColor: darkText,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
      ),
      cardTheme: CardThemeData(
        color: darkSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
        ),
      ),
      bottomSheetTheme: const BottomSheetThemeData(
        backgroundColor: darkSurface,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: darkSurfaceAlt,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(24),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: goldDark,
          foregroundColor: const Color(0xFF14110A),
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          shape: const StadiumBorder(),
        ),
      ),
      sliderTheme: const SliderThemeData(
        trackHeight: 3.5,
        activeTrackColor: Colors.white,
        inactiveTrackColor: Color(0x2EFFFFFF),
        thumbColor: Colors.white,
        thumbShape: RoundSliderThumbShape(enabledThumbRadius: 5.5),
        overlayShape: RoundSliderOverlayShape(overlayRadius: 14),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: darkSurfaceAlt,
        contentTextStyle: const TextStyle(color: darkText, fontSize: 13.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
    );
    if (isAr) {
      _cachedDarkAr = built;
    } else {
      _cachedDarkEn = built;
    }
    return built;
  }
}

class _SmoothPageTransitionsBuilder extends PageTransitionsBuilder {
  const _SmoothPageTransitionsBuilder();

  @override
  Widget buildTransitions<T>(
    PageRoute<T> route,
    BuildContext context,
    Animation<double> animation,
    Animation<double> secondaryAnimation,
    Widget child,
  ) {
    final curved = CurvedAnimation(
      parent: animation,
      curve: Curves.easeOutCubic,
      reverseCurve: Curves.easeInCubic,
    );
    return FadeTransition(
      opacity: curved,
      child: SlideTransition(
        position: Tween<Offset>(
          begin: const Offset(0.04, 0),
          end: Offset.zero,
        ).animate(curved),
        child: child,
      ),
    );
  }
}
