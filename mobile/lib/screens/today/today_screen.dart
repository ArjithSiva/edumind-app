import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import 'assignments_tab.dart';
import 'dashboard_tab.dart';
import 'planner_tab.dart';

class TodayScreen extends ConsumerStatefulWidget {
  const TodayScreen({super.key});

  @override
  ConsumerState<TodayScreen> createState() => _TodayScreenState();
}

class _TodayScreenState extends ConsumerState<TodayScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final user = ref.watch(authStateProvider).user;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final firstName = (user?.name ?? '').trim().split(' ').first;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 12, 8),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Today', style: Theme.of(context).textTheme.headlineMedium),
                    const SizedBox(height: 2),
                    Text(
                      firstName.isEmpty ? 'What to study now' : 'Hi $firstName — what to study now',
                      style: Theme.of(context).textTheme.bodyMedium,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: isDark ? 'Switch to light theme' : 'Switch to dark theme',
                onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
                icon: Icon(isDark ? LucideIcons.sun : LucideIcons.moon, size: 20),
              ),
            ],
          ),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                _UnderlineTab(label: 'Overview', selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                const SizedBox(width: 16),
                _UnderlineTab(label: 'Planner', selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
                const SizedBox(width: 16),
                _UnderlineTab(label: 'Assignments', selected: _tab == 2, onTap: () => setState(() => _tab = 2)),
              ],
            ),
          ),
        ),
        Container(height: 1, color: t.border),
        Expanded(
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: switch (_tab) {
              0 => const DashboardTab(key: ValueKey('today-overview')),
              1 => const PlannerTab(key: ValueKey('today-planner')),
              _ => const AssignmentsTab(key: ValueKey('today-assignments')),
            },
          ),
        ),
      ],
    );
  }
}

class _UnderlineTab extends StatelessWidget {
  const _UnderlineTab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                color: selected ? t.brand : t.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              height: 2,
              width: selected ? 28 : 0,
              decoration: BoxDecoration(
                color: t.brand,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
