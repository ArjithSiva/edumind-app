import 'package:material_ui/material_ui.dart';

/// Semantic design tokens for EduMind AI (Clean Layered M3).
///
/// Zero decorative dots and zero edge accent strips — hierarchy comes from
/// layered surfaces, uniform 1px hairline borders, and typography.
@immutable
class EduMindTokens extends ThemeExtension<EduMindTokens> {
  const EduMindTokens({
    required this.brand,
    required this.brandSoft,
    required this.navy,
    required this.background,
    required this.surface,
    required this.surfaceElevated,
    required this.border,
    required this.borderStrong,
    required this.textPrimary,
    required this.textSecondary,
    required this.textMuted,
    required this.success,
    required this.successSoft,
    required this.warning,
    required this.warningSoft,
    required this.danger,
    required this.dangerSoft,
    required this.radiusCard,
    required this.radiusControl,
    required this.radiusBadge,
  });

  final Color brand;
  final Color brandSoft;
  final Color navy;
  final Color background;
  final Color surface;
  final Color surfaceElevated;
  final Color border;
  final Color borderStrong;
  final Color textPrimary;
  final Color textSecondary;
  final Color textMuted;
  final Color success;
  final Color successSoft;
  final Color warning;
  final Color warningSoft;
  final Color danger;
  final Color dangerSoft;
  final double radiusCard;
  final double radiusControl;
  final double radiusBadge;

  static const EduMindTokens light = EduMindTokens(
    brand: Color(0xFF2F5BEA),
    brandSoft: Color(0xFFEAF0FE),
    navy: Color(0xFF152253),
    background: Color(0xFFF4F6FC),
    surface: Color(0xFFFFFFFF),
    surfaceElevated: Color(0xFFFFFFFF),
    border: Color(0xFFE4E9F4),
    borderStrong: Color(0xFFCFD8EC),
    textPrimary: Color(0xFF121A2E),
    textSecondary: Color(0xFF475470),
    textMuted: Color(0xFF6B7894),
    success: Color(0xFF15803D),
    successSoft: Color(0xFFECFDF3),
    warning: Color(0xFFB45309),
    warningSoft: Color(0xFFFFFBEB),
    danger: Color(0xFFB91C1C),
    dangerSoft: Color(0xFFFEF2F2),
    radiusCard: 16,
    radiusControl: 12,
    radiusBadge: 8,
  );

  static const EduMindTokens dark = EduMindTokens(
    brand: Color(0xFF5B83FF),
    brandSoft: Color(0xFF1A2547),
    navy: Color(0xFF0D1226),
    background: Color(0xFF0A0E1C),
    surface: Color(0xFF111729),
    surfaceElevated: Color(0xFF172038),
    border: Color(0xFF222B45),
    borderStrong: Color(0xFF313D5E),
    textPrimary: Color(0xFFE8ECF7),
    textSecondary: Color(0xFFB3BDD6),
    textMuted: Color(0xFF8390B0),
    success: Color(0xFF4ADE80),
    successSoft: Color(0xFF102A1E),
    warning: Color(0xFFFBBF24),
    warningSoft: Color(0xFF2B2210),
    danger: Color(0xFFF87171),
    dangerSoft: Color(0xFF2D1519),
    radiusCard: 16,
    radiusControl: 12,
    radiusBadge: 8,
  );

  @override
  EduMindTokens copyWith({
    Color? brand,
    Color? brandSoft,
    Color? navy,
    Color? background,
    Color? surface,
    Color? surfaceElevated,
    Color? border,
    Color? borderStrong,
    Color? textPrimary,
    Color? textSecondary,
    Color? textMuted,
    Color? success,
    Color? successSoft,
    Color? warning,
    Color? warningSoft,
    Color? danger,
    Color? dangerSoft,
    double? radiusCard,
    double? radiusControl,
    double? radiusBadge,
  }) {
    return EduMindTokens(
      brand: brand ?? this.brand,
      brandSoft: brandSoft ?? this.brandSoft,
      navy: navy ?? this.navy,
      background: background ?? this.background,
      surface: surface ?? this.surface,
      surfaceElevated: surfaceElevated ?? this.surfaceElevated,
      border: border ?? this.border,
      borderStrong: borderStrong ?? this.borderStrong,
      textPrimary: textPrimary ?? this.textPrimary,
      textSecondary: textSecondary ?? this.textSecondary,
      textMuted: textMuted ?? this.textMuted,
      success: success ?? this.success,
      successSoft: successSoft ?? this.successSoft,
      warning: warning ?? this.warning,
      warningSoft: warningSoft ?? this.warningSoft,
      danger: danger ?? this.danger,
      dangerSoft: dangerSoft ?? this.dangerSoft,
      radiusCard: radiusCard ?? this.radiusCard,
      radiusControl: radiusControl ?? this.radiusControl,
      radiusBadge: radiusBadge ?? this.radiusBadge,
    );
  }

  @override
  EduMindTokens lerp(ThemeExtension<EduMindTokens>? other, double t) {
    if (other is! EduMindTokens) return this;
    return EduMindTokens(
      brand: Color.lerp(brand, other.brand, t) ?? brand,
      brandSoft: Color.lerp(brandSoft, other.brandSoft, t) ?? brandSoft,
      navy: Color.lerp(navy, other.navy, t) ?? navy,
      background: Color.lerp(background, other.background, t) ?? background,
      surface: Color.lerp(surface, other.surface, t) ?? surface,
      surfaceElevated: Color.lerp(surfaceElevated, other.surfaceElevated, t) ?? surfaceElevated,
      border: Color.lerp(border, other.border, t) ?? border,
      borderStrong: Color.lerp(borderStrong, other.borderStrong, t) ?? borderStrong,
      textPrimary: Color.lerp(textPrimary, other.textPrimary, t) ?? textPrimary,
      textSecondary: Color.lerp(textSecondary, other.textSecondary, t) ?? textSecondary,
      textMuted: Color.lerp(textMuted, other.textMuted, t) ?? textMuted,
      success: Color.lerp(success, other.success, t) ?? success,
      successSoft: Color.lerp(successSoft, other.successSoft, t) ?? successSoft,
      warning: Color.lerp(warning, other.warning, t) ?? warning,
      warningSoft: Color.lerp(warningSoft, other.warningSoft, t) ?? warningSoft,
      danger: Color.lerp(danger, other.danger, t) ?? danger,
      dangerSoft: Color.lerp(dangerSoft, other.dangerSoft, t) ?? dangerSoft,
      radiusCard: lerpDouble(radiusCard, other.radiusCard, t),
      radiusControl: lerpDouble(radiusControl, other.radiusControl, t),
      radiusBadge: lerpDouble(radiusBadge, other.radiusBadge, t),
    );
  }

  static double lerpDouble(double a, double b, double t) => a + (b - a) * t;
}

extension EduMindTokensX on BuildContext {
  EduMindTokens get tokens =>
      Theme.of(this).extension<EduMindTokens>() ?? EduMindTokens.light;
}
