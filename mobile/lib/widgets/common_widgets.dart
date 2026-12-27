import 'package:material_ui/material_ui.dart';
import '../theme/app_theme.dart';

/// Clean 1px hairline card matching EduMind AI web surfaces.
class EduCard extends StatelessWidget {
  const EduCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.onTap,
    this.color,
  });

  final Widget child;
  final EdgeInsetsGeometry padding;
  final VoidCallback? onTap;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(14);
    final surface = color ?? context.eduSurface;
    return Material(
      color: surface,
      shape: RoundedRectangleBorder(
        borderRadius: radius,
        side: BorderSide(color: context.eduLine, width: 1),
      ),
      clipBehavior: Clip.antiAlias,
      child: onTap != null
          ? InkWell(
              onTap: onTap,
              child: Padding(padding: padding, child: child),
            )
          : Padding(padding: padding, child: child),
    );
  }
}

/// Non-intrusive banner for demo accounts or offline cached states.
class EduNoticeBanner extends StatelessWidget {
  const EduNoticeBanner({
    super.key,
    required this.icon,
    required this.message,
    this.tone = EduNoticeTone.info,
  });

  final IconData icon;
  final String message;
  final EduNoticeTone tone;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (tone) {
      EduNoticeTone.info => (context.eduBrandSoft, context.eduBrand),
      EduNoticeTone.warning => (context.eduAmberSoft, context.eduAmber),
      EduNoticeTone.danger => (context.eduRedSoft, context.eduRed),
      EduNoticeTone.success => (context.eduGreenSoft, context.eduGreen),
    };
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: fg.withValues(alpha: 0.2)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 17, color: fg),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                color: fg,
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

enum EduNoticeTone { info, warning, danger, success }

/// Clean empty/error state with optional action button.
class EduEmptyState extends StatelessWidget {
  const EduEmptyState({
    super.key,
    required this.icon,
    required this.title,
    required this.subtitle,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 52,
              height: 52,
              decoration: BoxDecoration(
                color: context.eduBrandSoft,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, size: 26, color: context.eduBrand),
            ),
            const SizedBox(height: 14),
            Text(
              title,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: context.eduText,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 13.5,
                color: context.eduMuted,
                height: 1.4,
              ),
            ),
            if (actionLabel != null && onAction != null) ...[
              const SizedBox(height: 16),
              FilledButton(onPressed: onAction, child: Text(actionLabel!)),
            ],
          ],
        ),
      ),
    );
  }
}

void showDemoSnack(BuildContext context, String action) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(
        'Demo account is read-only for $action. Create a free account to save changes.',
      ),
    ),
  );
}

void showErrorSnack(BuildContext context, String message) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(message),
      backgroundColor: context.eduRed,
    ),
  );
}

/// Smooth GPU-friendly shimmer skeleton loader (replaces bare spinners).
class EduShimmerBox extends StatefulWidget {
  const EduShimmerBox({
    super.key,
    required this.height,
    this.width = double.infinity,
    this.borderRadius = 10,
    this.baseColor,
    this.highlightColor,
  });

  final double height;
  final double width;
  final double borderRadius;
  final Color? baseColor;
  final Color? highlightColor;

  @override
  State<EduShimmerBox> createState() => _EduShimmerBoxState();
}

class _EduShimmerBoxState extends State<EduShimmerBox>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1200),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller.stop();
    } else if (!_controller.isAnimating) {
      _controller.repeat();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final base = widget.baseColor ??
        (context.isDark ? EduColors.darkNavy2 : EduColors.lightLine);
    final highlight = widget.highlightColor ??
        (context.isDark ? EduColors.darkBrandSoft : EduColors.lightSurface2);

    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final t = _controller.value * 2 - 1;
        return Container(
          height: widget.height,
          width: widget.width,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(widget.borderRadius),
            gradient: LinearGradient(
              begin: Alignment(t - 1, 0),
              end: Alignment(t + 1, 0),
              colors: [base, highlight, base],
            ),
          ),
        );
      },
    );
  }
}

/// Tactile press-scale wrapper mirroring web `whileTap={{ scale: 0.97 }}`.
class EduScaleTap extends StatefulWidget {
  const EduScaleTap({
    super.key,
    required this.child,
    this.onTap,
    this.scale = 0.97,
  });

  final Widget child;
  final VoidCallback? onTap;
  final double scale;

  @override
  State<EduScaleTap> createState() => _EduScaleTapState();
}

class _EduScaleTapState extends State<EduScaleTap> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final disableAnim = MediaQuery.disableAnimationsOf(context);
    return GestureDetector(
      onTapDown: widget.onTap == null ? null : (_) => setState(() => _pressed = true),
      onTapUp: widget.onTap == null ? null : (_) => setState(() => _pressed = false),
      onTapCancel: widget.onTap == null ? null : () => setState(() => _pressed = false),
      onTap: widget.onTap,
      behavior: HitTestBehavior.opaque,
      child: AnimatedScale(
        scale: (_pressed && !disableAnim) ? widget.scale : 1.0,
        duration: EduMotion.fast,
        curve: EduMotion.easeOutExpo,
        child: widget.child,
      ),
    );
  }
}
