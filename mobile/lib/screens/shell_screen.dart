import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../theme/app_tokens.dart';

/// Persistent 5-tab Material 3 navigation shell:
/// Today, Tutor, Library, Practice, Me.
class ShellScreen extends StatelessWidget {
  const ShellScreen({
    super.key,
    required this.navigationShell,
  });

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: navigationShell,
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: t.surface,
          border: Border(top: BorderSide(color: t.border, width: 1)),
        ),
        child: NavigationBar(
          selectedIndex: navigationShell.currentIndex,
          onDestinationSelected: (index) {
            navigationShell.goBranch(
              index,
              initialLocation: index == navigationShell.currentIndex,
            );
          },
          destinations: const [
            NavigationDestination(
              icon: Icon(LucideIcons.house),
              label: 'Today',
            ),
            NavigationDestination(
              icon: Icon(LucideIcons.bookOpen),
              label: 'Tutor',
            ),
            NavigationDestination(
              icon: Icon(LucideIcons.layers),
              label: 'Library',
            ),
            NavigationDestination(
              icon: Icon(LucideIcons.clipboardCheck),
              label: 'Practice',
            ),
            NavigationDestination(
              icon: Icon(LucideIcons.user),
              label: 'Me',
            ),
          ],
        ),
      ),
    );
  }
}
