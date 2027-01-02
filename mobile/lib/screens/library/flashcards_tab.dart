import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../models/library_models.dart';
import '../../state/auth_state.dart';
import '../../state/library_providers.dart';
import '../../state/providers.dart';
import '../../state/today_providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/markdown_math_view.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';

class FlashcardsTab extends ConsumerStatefulWidget {
  const FlashcardsTab({super.key});

  @override
  ConsumerState<FlashcardsTab> createState() => _FlashcardsTabState();
}

class _FlashcardsTabState extends ConsumerState<FlashcardsTab> {
  bool _showBack = false;
  bool _reviewing = false;
  String? _error;
  String? _status;

  Future<void> _rateCard(FlashcardItem card, int quality) async {
    setState(() {
      _reviewing = true;
      _error = null;
      _status = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/flashcards/${card.id}/review',
        data: {'quality': quality},
      );
      setState(() => _showBack = false);
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not save review.'));
    } finally {
      if (mounted) setState(() => _reviewing = false);
    }
  }

  Future<void> _deleteCard(FlashcardItem card) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/flashcards/${card.id}');
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete card.'));
    }
  }

  Future<void> _addCardDialog() async {
    final frontCtrl = TextEditingController();
    final backCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New flashcard'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: frontCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'Front (prompt)')),
            const SizedBox(height: 10),
            TextField(controller: backCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Back (answer)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Save')),
        ],
      ),
    );
    if (ok != true || frontCtrl.text.trim().isEmpty || backCtrl.text.trim().isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/flashcards',
        data: {'front': frontCtrl.text.trim(), 'back': backCtrl.text.trim(), 'topicId': 'general'},
      );
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not create flashcard.'));
    }
  }

  Future<void> _generateAiDeckDialog() async {
    final topicCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('AI flashcard deck'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            TextField(controller: topicCtrl, decoration: const InputDecoration(labelText: 'Topic', hintText: 'e.g. SQL Joins')),
            const SizedBox(height: 10),
            const ModelPickerChip(),
            const SizedBox(height: 8),
            const AiDataNotice(compact: true),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Generate 6')),
        ],
      ),
    );
    if (ok != true || topicCtrl.text.trim().length < 2) return;
    setState(() {
      _error = null;
      _status = 'Generating flashcards...';
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/flashcards/generate',
        data: {'topic': topicCtrl.text.trim(), 'count': 6},
      );
      final rawCards = res.data?['cards'];
      if (rawCards is List && rawCards.isNotEmpty) {
        await ref.read(apiClientProvider).dio.post<void>(
          '/flashcards/bulk',
          data: {'topicId': topicCtrl.text.trim(), 'cards': rawCards},
        );
      }
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = 'Generated flashcards added to your deck.');
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _status = null;
        _error = extractApiError(e, 'Could not generate flashcards.');
      });
    }
  }

  Future<void> _shareDeck() async {
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/share/deck',
        data: {'title': 'EduMind Study Deck', 'topicId': 'all'},
      );
      final slug = res.data?['slug']?.toString();
      if (slug == null || slug.isEmpty) return;
      final url = 'https://edumind-app.vercel.app/share/deck/$slug';
      await SharePlus.instance.share(ShareParams(text: 'Study my EduMind flashcard deck: $url'));
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not share deck.'));
    }
  }

  Future<void> _cloneDeckDialog() async {
    final ctrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Clone shared deck'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(
            labelText: 'Deck URL or slug',
            hintText: 'https://edumind-app.vercel.app/share/deck/...',
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Clone')),
        ],
      ),
    );
    if (ok != true) return;
    final slug = extractDeckSlug(ctrl.text);
    if (slug.isEmpty) {
      setState(() => _error = 'Enter a valid deck URL or slug.');
      return;
    }
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/share/deck/$slug/clone',
          );
      final cloned = (res.data?['cloned'] ?? res.data?['imported'] ?? 0);
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = 'Cloned $cloned cards from shared deck.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not clone deck.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final reduceMotion = MediaQuery.disableAnimationsOf(context);
    final asyncDeck = ref.watch(flashcardsProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(flashcardsProvider);
        await ref.read(flashcardsProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              FilledButton.icon(
                onPressed: _addCardDialog,
                icon: const Icon(LucideIcons.plus, size: 15),
                label: const Text('Card'),
                style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
              ),
              OutlinedButton.icon(
                onPressed: _generateAiDeckDialog,
                icon: const Icon(LucideIcons.sparkles, size: 15),
                label: const Text('AI Deck'),
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
              ),
              OutlinedButton.icon(
                onPressed: _shareDeck,
                icon: const Icon(LucideIcons.share2, size: 15),
                label: const Text('Share'),
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
              ),
              OutlinedButton.icon(
                onPressed: _cloneDeckDialog,
                icon: const Icon(LucideIcons.download, size: 15),
                label: const Text('Clone'),
                style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (_error != null) ...[ErrorBanner(message: _error!), const SizedBox(height: 10)],
          if (_status != null) ...[
            SurfaceCard(
              color: t.brandSoft,
              borderColor: t.brand.withValues(alpha: 0.25),
              padding: const EdgeInsets.all(10),
              child: Text(_status!, style: TextStyle(color: t.brand, fontSize: 13)),
            ),
            const SizedBox(height: 10),
          ],
          asyncDeck.when(
            loading: () => const Column(
              children: [SkeletonBox(height: 160), SizedBox(height: 12), SkeletonBox(height: 60)],
            ),
            error: (_, _) => ErrorBanner(
              message: 'Could not load flashcards.',
              onRetry: () => ref.invalidate(flashcardsProvider),
            ),
            data: (deck) {
              final current = deck.dueCards.isNotEmpty ? deck.dueCards.first : null;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      SoftBadge(label: '${deck.dueCount} due today'),
                      const SizedBox(width: 8),
                      SoftBadge(label: '${deck.totalCount} total'),
                      if (deck.fromCache) ...[
                        const SizedBox(width: 8),
                        const SoftBadge(label: 'Cached', icon: LucideIcons.wifiOff),
                      ],
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (current != null) ...[
                    SurfaceCard(
                      onTap: () => setState(() => _showBack = !_showBack),
                      padding: const EdgeInsets.all(18),
                      child: AnimatedSwitcher(
                        duration: reduceMotion ? Duration.zero : const Duration(milliseconds: 180),
                        child: Column(
                          key: ValueKey('${current.id}-$_showBack'),
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _showBack ? 'ANSWER' : 'QUESTION (TAP TO FLIP)',
                              style: Theme.of(context).textTheme.labelSmall,
                            ),
                            const SizedBox(height: 10),
                            ConstrainedBox(
                              constraints: const BoxConstraints(maxHeight: 220),
                              child: SingleChildScrollView(
                                child: MarkdownMathView(
                                  data: _showBack ? current.back : current.front,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    if (_showBack)
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton(
                            onPressed: _reviewing ? null : () => _rateCard(current, 1),
                            child: const Text('Again'),
                          ),
                          OutlinedButton(
                            onPressed: _reviewing ? null : () => _rateCard(current, 3),
                            child: const Text('Hard'),
                          ),
                          FilledButton(
                            onPressed: _reviewing ? null : () => _rateCard(current, 4),
                            child: const Text('Good'),
                          ),
                          OutlinedButton(
                            onPressed: _reviewing ? null : () => _rateCard(current, 5),
                            child: const Text('Easy'),
                          ),
                        ],
                      )
                    else
                      FilledButton(
                        onPressed: () => setState(() => _showBack = true),
                        child: const Text('Show answer'),
                      ),
                  ] else
                    const EmptyStateView(
                      icon: LucideIcons.circleCheck,
                      title: 'All caught up!',
                      message: 'No flashcards due right now. Add cards or import them from Smart Notes.',
                    ),
                  const SizedBox(height: 16),
                  Text('Your deck', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  if (deck.allCards.isEmpty)
                    Text('No cards yet.', style: Theme.of(context).textTheme.bodyMedium)
                  else
                    ...deck.allCards.map(
                      (c) => Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: SurfaceCard(
                          padding: const EdgeInsets.fromLTRB(14, 10, 6, 10),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text(
                                  c.front,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: Theme.of(context).textTheme.bodyLarge,
                                ),
                              ),
                              IconButton(
                                tooltip: 'Delete card',
                                onPressed: () => _deleteCard(c),
                                icon: Icon(LucideIcons.trash2, size: 16, color: t.textMuted),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}
