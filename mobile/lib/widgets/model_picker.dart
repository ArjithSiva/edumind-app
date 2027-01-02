import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../models/user_model.dart';
import '../state/auth_state.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/app_tokens.dart';
import 'primitives.dart';

final selectedModelProvider = NotifierProvider<SelectedModelNotifier, AiModelInfo?>(
  SelectedModelNotifier.new,
);

class SelectedModelNotifier extends Notifier<AiModelInfo?> {
  @override
  AiModelInfo? build() {
    ref.watch(sessionEpochProvider);
    return null;
  }

  void select(AiModelInfo? model) => state = model;
}

final modelsCatalogProvider = FutureProvider<List<AiModelInfo>>((ref) async {
  ref.watch(sessionEpochProvider);
  final client = ref.watch(apiClientProvider);
  final res = await client.dio.get<Map<String, dynamic>>('/models');
  final raw = res.data?['models'];
  if (raw is! List) return const [];
  return raw
      .whereType<Map<String, dynamic>>()
      .map(AiModelInfo.fromJson)
      .where((m) => m.id.isNotEmpty)
      .toList();
});

/// Compact chip that opens the themed Model Picker bottom sheet.
class ModelPickerChip extends ConsumerWidget {
  const ModelPickerChip({super.key, this.capability});

  final String? capability;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final selected = ref.watch(selectedModelProvider);
    final label = selected?.displayName ?? 'Auto model';

    return InkWell(
      borderRadius: BorderRadius.circular(t.radiusBadge),
      onTap: () => showModelPickerSheet(context, capability: capability),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: t.surface,
          borderRadius: BorderRadius.circular(t.radiusBadge),
          border: Border.all(color: t.borderStrong, width: 1),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(LucideIcons.sparkles, size: 13, color: t.brand),
            const SizedBox(width: 6),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: t.textPrimary,
                ),
              ),
            ),
            const SizedBox(width: 4),
            Icon(LucideIcons.chevronDown, size: 14, color: t.textMuted),
          ],
        ),
      ),
    );
  }
}

Future<void> showModelPickerSheet(
  BuildContext context, {
  String? capability,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (ctx) => _ModelPickerSheet(capability: capability),
  );
}

class _ModelPickerSheet extends ConsumerStatefulWidget {
  const _ModelPickerSheet({this.capability});

  final String? capability;

  @override
  ConsumerState<_ModelPickerSheet> createState() => _ModelPickerSheetState();
}

class _ModelPickerSheetState extends ConsumerState<_ModelPickerSheet> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final asyncModels = ref.watch(modelsCatalogProvider);
    final selected = ref.watch(selectedModelProvider);

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.65,
      minChildSize: 0.4,
      maxChildSize: 0.9,
      builder: (context, scrollController) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: t.borderStrong,
                    borderRadius: BorderRadius.circular(2),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Choose AI model',
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  IconButton(
                    tooltip: 'Refresh models',
                    onPressed: () => ref.invalidate(modelsCatalogProvider),
                    icon: const Icon(LucideIcons.refreshCw, size: 18),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
                decoration: const InputDecoration(
                  hintText: 'Filter by name or provider...',
                  prefixIcon: Icon(LucideIcons.search, size: 18),
                ),
              ),
              const SizedBox(height: 12),
              Expanded(
                child: asyncModels.when(
                  loading: () => ListView(
                    controller: scrollController,
                    children: const [
                      SkeletonBox(height: 54),
                      SizedBox(height: 8),
                      SkeletonBox(height: 54),
                      SizedBox(height: 8),
                      SkeletonBox(height: 54),
                    ],
                  ),
                  error: (err, _) => ErrorBanner(
                    message: 'Could not load live models. Using Auto routing.',
                    onRetry: () => ref.invalidate(modelsCatalogProvider),
                  ),
                  data: (models) {
                    final filtered = models.where((m) {
                      if (widget.capability != null &&
                          m.capabilities.isNotEmpty &&
                          !m.capabilities.contains(widget.capability)) {
                        return false;
                      }
                      if (_query.isEmpty) return true;
                      return m.id.toLowerCase().contains(_query) ||
                          m.displayName.toLowerCase().contains(_query) ||
                          m.provider.toLowerCase().contains(_query);
                    }).toList();

                    return ListView.separated(
                      controller: scrollController,
                      itemCount: filtered.length + 1,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (context, index) {
                        if (index == 0) {
                          final isAuto = selected == null;
                          return SurfaceCard(
                            color: isAuto ? t.brandSoft : t.surface,
                            borderColor: isAuto ? t.brand : t.border,
                            padding: const EdgeInsets.all(12),
                            onTap: () {
                              ref.read(selectedModelProvider.notifier).select(null);
                              Navigator.of(context).pop();
                            },
                            child: Row(
                              children: [
                                Icon(LucideIcons.sparkles, size: 18, color: t.brand),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text('Auto (recommended)', style: Theme.of(context).textTheme.titleSmall),
                                      Text('Routes across Groq, Gemini & fallbacks', style: Theme.of(context).textTheme.bodySmall),
                                    ],
                                  ),
                                ),
                                if (isAuto) Icon(LucideIcons.check, size: 18, color: t.brand),
                              ],
                            ),
                          );
                        }

                        final m = filtered[index - 1];
                        final isSelected = selected?.selectionKey == m.selectionKey;
                        return SurfaceCard(
                          color: isSelected ? t.brandSoft : t.surface,
                          borderColor: isSelected ? t.brand : t.border,
                          padding: const EdgeInsets.all(12),
                          onTap: () {
                            ref.read(selectedModelProvider.notifier).select(m);
                            Navigator.of(context).pop();
                          },
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(m.displayName, style: Theme.of(context).textTheme.titleSmall),
                                    const SizedBox(height: 2),
                                    Text(
                                      m.provider.toUpperCase(),
                                      style: AppTheme.mono(context, fontSize: 11, color: t.textMuted),
                                    ),
                                  ],
                                ),
                              ),
                              if (isSelected) Icon(LucideIcons.check, size: 18, color: t.brand),
                            ],
                          ),
                        );
                      },
                    );
                  },
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}
