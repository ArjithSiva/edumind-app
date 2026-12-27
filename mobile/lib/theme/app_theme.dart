import 'package:material_ui/material_ui.dart';

/// EduMind AI design tokens (mirrors `packages/ui-kit/tokens.css`).
/// Strictly Navy + Brand Blue — no purple/violet overrides.
class EduColors {
  EduColors._();

  // Light palette (Direction A — Navy & Brand Blue, mirrors tokens.css)
  static const Color lightNavy = Color(0xFF152253);
  static const Color lightNavy2 = Color(0xFF1C2C6B);
  static const Color lightBrand = Color(0xFF2F5BEA);
  static const Color lightBrandSoft = Color(0xFFEAF0FF);
  static const Color lightBrandBorder = Color(0xFFD6E2FF);
  static const Color lightBg = Color(0xFFF4F6FC);
  static const Color lightSurface = Color(0xFFFFFFFF);
  static const Color lightSurface2 = Color(0xFFFAFBFE);
  static const Color lightText = Color(0xFF121A2E);
  static const Color lightText2 = Color(0xFF4B5468);
  static const Color lightMuted = Color(0xFF6B7488);
  static const Color lightLine = Color(0xFFE4E9F4);
  static const Color lightLineStrong = Color(0xFFCFD7EA);
  static const Color lightGreen = Color(0xFF14A35A);
  static const Color lightGreenSoft = Color(0xFFE6F7EE);
  static const Color lightAmber = Color(0xFFCF7A09);
  static const Color lightAmberSoft = Color(0xFFFDF2E0);
  static const Color lightRed = Color(0xFFD63B3B);
  static const Color lightRedSoft = Color(0xFFFDECEB);
  static const Color lightCodeBg = Color(0xFF152253);
  static const Color lightCodeText = Color(0xFFDCE5FF);

  // Dark palette
  static const Color darkNavy = Color(0xFF0D1226);
  static const Color darkNavy2 = Color(0xFF101D42);
  static const Color darkBrand = Color(0xFF5B83FF);
  static const Color darkBrandSoft = Color(0xFF1A2445);
  static const Color darkBrandBorder = Color(0xFF26335C);
  static const Color darkBg = Color(0xFF0A0E1C);
  static const Color darkSurface = Color(0xFF111729);
  static const Color darkSurface2 = Color(0xFF101D42);
  static const Color darkText = Color(0xFFE8ECF7);
  static const Color darkText2 = Color(0xFFB3BDD6);
  static const Color darkMuted = Color(0xFF7D88A3);
  static const Color darkLine = Color(0xFF222B45);
  static const Color darkLineStrong = Color(0xFF2E3A5C);
  static const Color darkGreen = Color(0xFF3ECF87);
  static const Color darkGreenSoft = Color(0xFF12301F);
  static const Color darkAmber = Color(0xFFF0A742);
  static const Color darkAmberSoft = Color(0xFF302213);
  static const Color darkRed = Color(0xFFF4706E);
  static const Color darkRedSoft = Color(0xFF341A1B);
  static const Color darkCodeBg = Color(0xFF060A16);
  static const Color darkCodeText = Color(0xFFC8D5FF);
}

extension EduPaletteContext on BuildContext {
  bool get isDark => Theme.of(this).brightness == Brightness.dark;
  Color get eduNavy => isDark ? EduColors.darkNavy : EduColors.lightNavy;
  Color get eduNavy2 => isDark ? EduColors.darkNavy2 : EduColors.lightNavy2;
  Color get eduBrand => isDark ? EduColors.darkBrand : EduColors.lightBrand;
  Color get eduBrandSoft =>
      isDark ? EduColors.darkBrandSoft : EduColors.lightBrandSoft;
  Color get eduBrandBorder =>
      isDark ? EduColors.darkBrandBorder : EduColors.lightBrandBorder;
  Color get eduBg => isDark ? EduColors.darkBg : EduColors.lightBg;
  Color get eduSurface =>
      isDark ? EduColors.darkSurface : EduColors.lightSurface;
  Color get eduSurface2 =>
      isDark ? EduColors.darkSurface2 : EduColors.lightSurface2;
  Color get eduText => isDark ? EduColors.darkText : EduColors.lightText;
  Color get eduText2 => isDark ? EduColors.darkText2 : EduColors.lightText2;
  Color get eduMuted => isDark ? EduColors.darkMuted : EduColors.lightMuted;
  Color get eduLine => isDark ? EduColors.darkLine : EduColors.lightLine;
  Color get eduLineStrong =>
      isDark ? EduColors.darkLineStrong : EduColors.lightLineStrong;
  Color get eduGreen => isDark ? EduColors.darkGreen : EduColors.lightGreen;
  Color get eduGreenSoft =>
      isDark ? EduColors.darkGreenSoft : EduColors.lightGreenSoft;
  Color get eduAmber => isDark ? EduColors.darkAmber : EduColors.lightAmber;
  Color get eduAmberSoft =>
      isDark ? EduColors.darkAmberSoft : EduColors.lightAmberSoft;
  Color get eduRed => isDark ? EduColors.darkRed : EduColors.lightRed;
  Color get eduRedSoft =>
      isDark ? EduColors.darkRedSoft : EduColors.lightRedSoft;
  Color get eduCodeBg => isDark ? EduColors.darkCodeBg : EduColors.lightCodeBg;
  Color get eduCodeText =>
      isDark ? EduColors.darkCodeText : EduColors.lightCodeText;
}

class AppTheme {
  AppTheme._();

  static const List<FontFeature> tabularNums = [FontFeature.tabularFigures()];

  static ThemeData get light => _build(Brightness.light);
  static ThemeData get dark => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final isDark = brightness == Brightness.dark;
    final bg = isDark ? EduColors.darkBg : EduColors.lightBg;
    final surface = isDark ? EduColors.darkSurface : EduColors.lightSurface;
    final surface2 = isDark ? EduColors.darkSurface2 : EduColors.lightSurface2;
    final brand = isDark ? EduColors.darkBrand : EduColors.lightBrand;
    final brandSoft =
        isDark ? EduColors.darkBrandSoft : EduColors.lightBrandSoft;
    final text = isDark ? EduColors.darkText : EduColors.lightText;
    final text2 = isDark ? EduColors.darkText2 : EduColors.lightText2;
    final muted = isDark ? EduColors.darkMuted : EduColors.lightMuted;
    final line = isDark ? EduColors.darkLine : EduColors.lightLine;
    final red = isDark ? EduColors.darkRed : EduColors.lightRed;

    final scheme = ColorScheme(
      brightness: brightness,
      primary: brand,
      onPrimary: Colors.white,
      primaryContainer: brandSoft,
      onPrimaryContainer: isDark ? Colors.white : EduColors.lightNavy,
      secondary: isDark ? EduColors.darkNavy2 : EduColors.lightNavy,
      onSecondary: Colors.white,
      secondaryContainer: surface2,
      onSecondaryContainer: text,
      error: red,
      onError: Colors.white,
      surface: surface,
      onSurface: text,
      onSurfaceVariant: text2,
      outline: line,
      outlineVariant: line,
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: bg,
      dividerColor: line,
      appBarTheme: AppBarTheme(
        backgroundColor: bg,
        foregroundColor: text,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: text,
          fontSize: 20,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: BorderSide(color: line, width: 1),
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: surface,
        surfaceTintColor: Colors.transparent,
        indicatorColor: brandSoft,
        elevation: 0,
        height: 64,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected ? brand : muted,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 22,
            color: selected ? brand : muted,
          );
        }),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: isDark ? EduColors.darkNavy : EduColors.lightSurface2,
        contentPadding:
            const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: line),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: line),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: BorderSide(color: brand, width: 1.5),
        ),
        hintStyle: TextStyle(color: muted, fontSize: 14),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: brand,
          foregroundColor: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: text,
          side: BorderSide(color: line),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: surface,
        surfaceTintColor: Colors.transparent,
        shape: const RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: isDark ? EduColors.darkNavy2 : EduColors.lightNavy,
        contentTextStyle: const TextStyle(color: Colors.white, fontSize: 13.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: surface2,
        selectedColor: brandSoft,
        side: BorderSide(color: line),
        labelStyle: TextStyle(color: text, fontSize: 12.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.all(Colors.white),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return brand;
          return isDark ? EduColors.darkNavy : EduColors.lightLineStrong;
        }),
        trackOutlineColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return brand;
          return isDark ? EduColors.darkLineStrong : EduColors.lightLineStrong;
        }),
      ),
    );
  }
}

/// Shared motion tokens mirroring `packages/ui-kit/motion.js`.
class EduMotion {
  EduMotion._();

  static const Duration fast = Duration(milliseconds: 160);
  static const Duration normal = Duration(milliseconds: 260);
  static const Curve easeOutExpo = Cubic(0.22, 1.0, 0.36, 1.0);
}
