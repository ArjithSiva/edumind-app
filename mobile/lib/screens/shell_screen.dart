import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../state/auth_state.dart';
import '../theme/app_tokens.dart';
import '../widgets/feature_tour.dart';

/// Persistent 5-tab Material 3 navigation shell:
/// Today, Tutor, Library, Practice, Me.
class ShellScreen extends ConsumerStatefulWidget {
  const ShellScreen({
    super.key,
    required this.navigationShell,
  });

  final StatefulNavigationShell navigationShell;

  @override
  ConsumerState<ShellScreen> createState() => _ShellScreenState();
}

class _ShellScreenState extends ConsumerState<ShellScreen> {
  String? _tourShownForUser;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _maybeShowTour();
  }

  Future<void> _maybeShowTour() async {
    final user = ref.read(authStateProvider).user;
    if (user == null || !user.shouldShowAutoTour) return;
    if (_tourShownForUser == user.id) return;
    final doneLocally = await ref.read(offlineCacheProvider).isTourDoneLocally(user.id);
    if (doneLocally || !mounted) return;
    _tourShownForUser = user.id;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      showFeatureTour(
        context,
        onComplete: () => ref.read(authStateProvider.notifier).markTourDone(),
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final auth = ref.watch(authStateProvider);

    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            if (auth.isOffline)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                decoration: BoxDecoration(
                  color: t.warningSoft,
                  border: Border(bottom: BorderSide(color: t.warning.withValues(alpha: 0.25))),
                ),
                child: Row(
                  children: [
                    Icon(LucideIcons.wifiOff, size: 15, color: t.warning),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        'Offline mode — showing saved profile.',
                        style: TextStyle(fontSize: 12.5, color: t.warning, fontWeight: FontWeight.w500),
                      ),
                    ),
                    TextButton(
                      onPressed: () => ref.read(authStateProvider.notifier).refreshUser(),
                      style: TextButton.styleFrom(
                        foregroundColor: t.warning,
                        minimumSize: const Size(0, 32),
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                      ),
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            Expanded(child: widget.navigationShell),
          ],
        ),
      ),
      bottomNavigationBar: DecoratedBox(
        decoration: BoxDecoration(
          color: t.surface,
          border: Border(top: BorderSide(color: t.border, width: 1)),
        ),
        child: NavigationBar(
          selectedIndex: widget.navigationShell.currentIndex,
          onDestinationSelected: (index) {
            widget.navigationShell.goBranch(
              index,
              initialLocation: index == widget.navigationShell.currentIndex,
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
