import 'package:material_ui/material_ui.dart';

import '../../../theme/app_tokens.dart';

/// Crisp theme-token-driven line chart for quiz score trends.
class TrendLineChart extends StatelessWidget {
  const TrendLineChart({super.key, required this.values});

  final List<double> values;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    if (values.isEmpty) {
      return SizedBox(
        height: 110,
        child: Center(
          child: Text('Take a quiz to plot your trend.', style: Theme.of(context).textTheme.bodySmall),
        ),
      );
    }
    return SizedBox(
      height: 130,
      width: double.infinity,
      child: CustomPaint(
        painter: _TrendPainter(
          values: values,
          lineColor: t.brand,
          fillColor: t.brand.withValues(alpha: 0.14),
          gridColor: t.border,
        ),
      ),
    );
  }
}

class _TrendPainter extends CustomPainter {
  _TrendPainter({
    required this.values,
    required this.lineColor,
    required this.fillColor,
    required this.gridColor,
  });

  final List<double> values;
  final Color lineColor;
  final Color fillColor;
  final Color gridColor;

  @override
  void paint(Canvas canvas, Size size) {
    final gridPaint = Paint()
      ..color = gridColor
      ..strokeWidth = 1;
    for (var i = 0; i <= 2; i++) {
      final y = size.height * (i / 2);
      canvas.drawLine(Offset(0, y), Offset(size.width, y), gridPaint);
    }

    if (values.length == 1) {
      final y = size.height * (1 - (values.first.clamp(0, 100) / 100));
      canvas.drawCircle(Offset(size.width / 2, y), 4, Paint()..color = lineColor);
      return;
    }

    final linePath = Path();
    final fillPath = Path();
    for (var i = 0; i < values.length; i++) {
      final x = size.width * (i / (values.length - 1));
      final y = size.height * (1 - (values[i].clamp(0, 100) / 100));
      if (i == 0) {
        linePath.moveTo(x, y);
        fillPath.moveTo(x, size.height);
        fillPath.lineTo(x, y);
      } else {
        linePath.lineTo(x, y);
        fillPath.lineTo(x, y);
      }
    }
    fillPath.lineTo(size.width, size.height);
    fillPath.close();

    canvas.drawPath(fillPath, Paint()..color = fillColor);
    canvas.drawPath(
      linePath,
      Paint()
        ..color = lineColor
        ..strokeWidth = 2.2
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round
        ..strokeJoin = StrokeJoin.round,
    );
  }

  @override
  bool shouldRepaint(covariant _TrendPainter oldDelegate) =>
      oldDelegate.values != values || oldDelegate.lineColor != lineColor;
}

/// Compact 12-week activity heatmap (scrollable horizontally for 320px safety).
class ActivityHeatmap extends StatelessWidget {
  const ActivityHeatmap({super.key, required this.cells});

  /// Activity intensity per day (minutes or XP), ordered oldest -> newest (up to 84 days).
  final List<int> cells;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final padded = List<int>.filled(84, 0);
    final start = (84 - cells.length).clamp(0, 84);
    for (var i = 0; i < cells.length && start + i < 84; i++) {
      padded[start + i] = cells[i];
    }

    Color colorFor(int v) {
      if (v <= 0) return t.background;
      if (v < 20) return t.brand.withValues(alpha: 0.25);
      if (v < 45) return t.brand.withValues(alpha: 0.55);
      return t.brand;
    }

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: List.generate(12, (week) {
          return Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Column(
              children: List.generate(7, (day) {
                final val = padded[week * 7 + day];
                return Container(
                  width: 14,
                  height: 14,
                  margin: const EdgeInsets.only(bottom: 4),
                  decoration: BoxDecoration(
                    color: colorFor(val),
                    borderRadius: BorderRadius.circular(3),
                    border: Border.all(color: t.border, width: 0.7),
                  ),
                );
              }),
            ),
          );
        }),
      ),
    );
  }
}
