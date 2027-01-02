import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';

/// Shown during cold-start `/api/auth/me` bootstrap so signed-in users
/// never see a flash of `/login`.
class BootScreen extends StatelessWidget {
  const BootScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 340),
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: SurfaceCard(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 36,
                          height: 36,
                          decoration: BoxDecoration(
                            color: t.brandSoft,
                            borderRadius: BorderRadius.circular(10),
                            border: Border.all(color: t.border),
                          ),
                          child: Icon(LucideIcons.bookOpen, size: 18, color: t.brand),
                        ),
                        const SizedBox(width: 12),
                        Text('EduMind AI', style: Theme.of(context).textTheme.titleLarge),
                      ],
                    ),
                    const SizedBox(height: 18),
                    const SkeletonBox(height: 14, width: 210),
                    const SizedBox(height: 10),
                    const SkeletonBox(height: 14, width: 160),
                    const SizedBox(height: 18),
                    const Row(
                      children: [
                        Expanded(child: SkeletonBox(height: 48)),
                        SizedBox(width: 10),
                        Expanded(child: SkeletonBox(height: 48)),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
