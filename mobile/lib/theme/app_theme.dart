import 'package:material_ui/material_ui.dart';

import 'app_tokens.dart';

class AppTheme {
  const AppTheme._();

  static const String displayFont = 'Plus Jakarta Sans';
  static const String bodyFont = 'Inter';
  static const String monoFont = 'JetBrains Mono';

  static ThemeData light() => _build(Brightness.light, EduMindTokens.light);
  static ThemeData dark() => _build(Brightness.dark, EduMindTokens.dark);

  static TextStyle mono(
    BuildContext context, {
    double fontSize = 13,
    FontWeight fontWeight = FontWeight.w500,
    Color? color,
  }) {
    return TextStyle(
      fontFamily: monoFont,
      fontSize: fontSize,
      fontWeight: fontWeight,
      color: color ?? context.tokens.textPrimary,
      fontFeatures: const [FontFeature.tabularFigures()],
    );
  }

  static ThemeData _build(Brightness brightness, EduMindTokens t) {
    final isDark = brightness == Brightness.dark;
    final colorScheme = ColorScheme(
      brightness: brightness,
      primary: t.brand,
      onPrimary: isDark ? const Color(0xFF0A0E1C) : Colors.white,
      primaryContainer: t.brandSoft,
      onPrimaryContainer: t.brand,
      secondary: t.navy,
      onSecondary: Colors.white,
      secondaryContainer: isDark ? const Color(0xFF192240) : const Color(0xFFE7ECF8),
      onSecondaryContainer: t.textPrimary,
      error: t.danger,
      onError: isDark ? const Color(0xFF1F0A0A) : Colors.white,
      surface: t.surface,
      onSurface: t.textPrimary,
      onSurfaceVariant: t.textSecondary,
      outline: t.borderStrong,
      outlineVariant: t.border,
      surfaceContainerLowest: t.background,
      surfaceContainerLow: t.surface,
      surfaceContainer: t.surface,
      surfaceContainerHigh: t.surfaceElevated,
      surfaceContainerHighest: t.brandSoft,
    );

    final baseText = TextTheme(
      displayLarge: TextStyle(fontFamily: displayFont, fontSize: 32, fontWeight: FontWeight.w700, height: 1.18, color: t.textPrimary),
      displayMedium: TextStyle(fontFamily: displayFont, fontSize: 26, fontWeight: FontWeight.w700, height: 1.2, color: t.textPrimary),
      headlineMedium: TextStyle(fontFamily: displayFont, fontSize: 22, fontWeight: FontWeight.w700, height: 1.24, color: t.textPrimary),
      headlineSmall: TextStyle(fontFamily: displayFont, fontSize: 19, fontWeight: FontWeight.w700, height: 1.28, color: t.textPrimary),
      titleLarge: TextStyle(fontFamily: displayFont, fontSize: 17, fontWeight: FontWeight.w600, height: 1.3, color: t.textPrimary),
      titleMedium: TextStyle(fontFamily: displayFont, fontSize: 15, fontWeight: FontWeight.w600, height: 1.35, color: t.textPrimary),
      titleSmall: TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w600, height: 1.35, color: t.textPrimary),
      bodyLarge: TextStyle(fontFamily: bodyFont, fontSize: 15, fontWeight: FontWeight.w400, height: 1.5, color: t.textPrimary),
      bodyMedium: TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w400, height: 1.48, color: t.textSecondary),
      bodySmall: TextStyle(fontFamily: bodyFont, fontSize: 12, fontWeight: FontWeight.w400, height: 1.4, color: t.textMuted),
      labelLarge: TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w600, color: t.textPrimary),
      labelMedium: TextStyle(fontFamily: bodyFont, fontSize: 12, fontWeight: FontWeight.w600, color: t.textSecondary),
      labelSmall: TextStyle(fontFamily: monoFont, fontSize: 11, fontWeight: FontWeight.w500, letterSpacing: 0.4, color: t.textMuted),
    );

    return ThemeData(
      useMaterial3: true,
      brightness: brightness,
      colorScheme: colorScheme,
      scaffoldBackgroundColor: t.background,
      fontFamily: bodyFont,
      textTheme: baseText,
      extensions: [t],
      appBarTheme: AppBarTheme(
        backgroundColor: t.background,
        foregroundColor: t.textPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        titleTextStyle: baseText.headlineSmall,
        surfaceTintColor: Colors.transparent,
        shape: Border(bottom: BorderSide(color: t.border, width: 1)),
      ),
      cardTheme: CardThemeData(
        color: t.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(t.radiusCard),
          side: BorderSide(color: t.border, width: 1),
        ),
      ),
      dividerTheme: DividerThemeData(color: t.border, thickness: 1, space: 1),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: t.brand,
          foregroundColor: isDark ? const Color(0xFF0A0E1C) : Colors.white,
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(t.radiusControl),
          ),
          textStyle: const TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w600),
          elevation: 0,
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: t.textPrimary,
          minimumSize: const Size(0, 48),
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          side: BorderSide(color: t.borderStrong, width: 1),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(t.radiusControl),
          ),
          textStyle: const TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: t.brand,
          minimumSize: const Size(0, 44),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(t.radiusControl),
          ),
          textStyle: const TextStyle(fontFamily: bodyFont, fontSize: 14, fontWeight: FontWeight.w600),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: t.surface,
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radiusControl),
          borderSide: BorderSide(color: t.border, width: 1),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radiusControl),
          borderSide: BorderSide(color: t.border, width: 1),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radiusControl),
          borderSide: BorderSide(color: t.brand, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radiusControl),
          borderSide: BorderSide(color: t.danger, width: 1),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(t.radiusControl),
          borderSide: BorderSide(color: t.danger, width: 1.5),
        ),
        labelStyle: TextStyle(fontFamily: bodyFont, color: t.textSecondary, fontSize: 14),
        hintStyle: TextStyle(fontFamily: bodyFont, color: t.textMuted, fontSize: 14),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: t.surface,
        indicatorColor: t.brandSoft,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        height: 68,
        labelTextStyle: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return TextStyle(
            fontFamily: bodyFont,
            fontSize: 11.5,
            fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
            color: selected ? t.brand : t.textMuted,
          );
        }),
        iconTheme: WidgetStateProperty.resolveWith((states) {
          final selected = states.contains(WidgetState.selected);
          return IconThemeData(
            size: 21,
            color: selected ? t.brand : t.textMuted,
          );
        }),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: t.surfaceElevated,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: BorderSide(color: t.border, width: 1),
        ),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: t.surfaceElevated,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: const BorderRadius.vertical(top: Radius.circular(20)),
          side: BorderSide(color: t.border, width: 1),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        backgroundColor: t.navy,
        contentTextStyle: const TextStyle(fontFamily: bodyFont, color: Colors.white, fontSize: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(t.radiusControl)),
      ),
      checkboxTheme: CheckboxThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)),
        side: BorderSide(color: t.borderStrong, width: 1.5),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return Colors.white;
          return t.textMuted;
        }),
        trackColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return t.brand;
          return t.background;
        }),
        trackOutlineColor: WidgetStateProperty.resolveWith((states) {
          if (states.contains(WidgetState.selected)) return t.brand;
          return t.borderStrong;
        }),
      ),
    );
  }
}
