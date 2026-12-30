import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_cache.dart';
import '../state/auth_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key});

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  int _segment = 0; // 0 = Flashcards, 1 = Notes

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Library')),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 10),
            child: SizedBox(
              width: double.infinity,
              child: SegmentedButton<int>(
                segments: const [
                  ButtonSegment(
                    value: 0,
                    label: Text('Flashcards'),
                    icon: Icon(Icons.style_outlined, size: 18),
                  ),
                  ButtonSegment(
                    value: 1,
                    label: Text('Notes'),
                    icon: Icon(Icons.description_outlined, size: 18),
                  ),
                ],
                selected: {_segment},
                onSelectionChanged: (sel) =>
                    setState(() => _segment = sel.first),
              ),
            ),
          ),
          Expanded(
            child: _segment == 0
                ? const _FlashcardsTab()
                : const _NotesTab(),
          ),
        ],
      ),
    );
  }
}

// ============================================================================
// Flashcards Tab
// ============================================================================
class _FlashcardsTab extends StatefulWidget {
  const _FlashcardsTab();

  @override
  State<_FlashcardsTab> createState() => _FlashcardsTabState();
}

class _FlashcardsTabState extends State<_FlashcardsTab> {
  List<FlashcardItem> _cards = [];
  String _selectedDeck = 'all';
  int _studyIndex = 0;
  bool _showBack = false;
  bool _loading = true;
  bool _offline = false;
  int _queuedReviews = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  List<String> get _decks {
    final set = <String>{'all'};
    for (final c in _cards) {
      if (c.topicId.isNotEmpty) set.add(c.topicId);
    }
    return set.toList();
  }

  List<FlashcardItem> get _filteredCards {
    if (_selectedDeck == 'all') return _cards;
    return _cards.where((c) => c.topicId == _selectedDeck).toList();
  }

  Future<void> _flushReviewQueue() async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    final auth = context.read<AuthState>();
    if (auth.isDemo) return;

    final queue = cache.readQueuedReviews();
    if (queue.isEmpty) return;

    final remaining = <QueuedFlashcardReview>[];
    for (final item in queue) {
      try {
        await api.reviewFlashcard(item.cardId, item.quality);
      } on ApiException catch (e) {
        if (e.isNetworkError) {
          remaining.add(item);
        }
        // Drop permanent errors (e.g., deleted card / 404).
      }
    }
    await cache.saveQueuedReviews(remaining);
    if (mounted) {
      setState(() => _queuedReviews = remaining.length);
    }
  }

  Future<void> _load() async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    try {
      await _flushReviewQueue();
      final cards = await api.getFlashcards(limit: 50);
      await cache.saveFlashcards(cards);
      if (!mounted) return;
      setState(() {
        _cards = cards;
        _offline = false;
        _loading = false;
        _studyIndex = 0;
        _showBack = false;
        _queuedReviews = cache.readQueuedReviews().length;
      });
    } on ApiException catch (e) {
      final cached = cache.readFlashcards();
      if (!mounted) return;
      setState(() {
        _cards = cached;
        _offline = e.isNetworkError;
        _loading = false;
        _queuedReviews = cache.readQueuedReviews().length;
      });
    }
  }

  Future<void> _rateCard(FlashcardItem card, int quality) async {
    final auth = context.read<AuthState>();
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();

    // Advance card immediately for snappy UX
    final filtered = _filteredCards;
    setState(() {
      _showBack = false;
      if (filtered.isNotEmpty) {
        _studyIndex = (_studyIndex + 1) % filtered.length;
      }
    });

    if (auth.isDemo) {
      showDemoSnack(context, 'saving flashcard reviews');
      return;
    }

    try {
      await api.reviewFlashcard(card.id, quality);
    } on ApiException catch (e) {
      if (e.isNetworkError) {
        await cache.enqueueReview(card.id, quality);
        if (!mounted) return;
        setState(() => _queuedReviews = cache.readQueuedReviews().length);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Review saved offline — will sync when online.'),
          ),
        );
      } else if (mounted) {
        showErrorSnack(context, e.message);
      }
    }
  }

  Future<void> _showAddCardSheet() async {
    final auth = context.read<AuthState>();
    if (auth.isDemo) {
      showDemoSnack(context, 'creating flashcards');
      return;
    }
    final frontCtrl = TextEditingController();
    final backCtrl = TextEditingController();
    final deckCtrl = TextEditingController(
      text: _selectedDeck == 'all' ? 'general' : _selectedDeck,
    );
    bool saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                16,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Add flashcard',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: ctx.eduText,
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: deckCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Deck / Topic',
                      hintText: 'e.g. sql-joins',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: frontCtrl,
                    maxLines: 2,
                    decoration: const InputDecoration(
                      labelText: 'Front (Question)',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: backCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Back (Answer)',
                    ),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: saving
                        ? null
                        : () async {
                            final front = frontCtrl.text.trim();
                            final back = backCtrl.text.trim();
                            if (front.isEmpty || back.isEmpty) return;
                            setSheetState(() => saving = true);
                            try {
                              final api = context.read<ApiClient>();
                              final cache = context.read<OfflineCache>();
                              final created = await api.createFlashcard(
                                front: front,
                                back: back,
                                topicId: deckCtrl.text.trim(),
                              );
                              if (!mounted || !sheetCtx.mounted) return;
                              setState(() => _cards = [created, ..._cards]);
                              await cache.saveFlashcards(_cards);
                              if (sheetCtx.mounted) Navigator.pop(sheetCtx);
                            } on ApiException catch (e) {
                              setSheetState(() => saving = false);
                              if (mounted) showErrorSnack(context, e.message);
                            }
                          },
                    child: saving
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Text('Save card'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    frontCtrl.dispose();
    backCtrl.dispose();
    deckCtrl.dispose();
  }

  Future<void> _showGenerateAiSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _GenerateFlashcardsSheet(
        onSaved: () {
          _load();
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _filteredCards;
    final activeCard =
        filtered.isEmpty ? null : filtered[_studyIndex % filtered.length];

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
        children: [
          Row(
            children: [
              Expanded(
                child: FilledButton.icon(
                  onPressed: _showGenerateAiSheet,
                  icon: const Icon(Icons.auto_awesome_rounded, size: 18),
                  label: const Text('Generate AI'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: OutlinedButton.icon(
                  onPressed: _showAddCardSheet,
                  icon: const Icon(Icons.add_rounded, size: 18),
                  label: const Text('Add card'),
                ),
              ),
            ],
          ),
          if (_offline) ...[
            const SizedBox(height: 10),
            const EduNoticeBanner(
              icon: Icons.cloud_off_rounded,
              message:
                  'Offline mode — reading cached flashcards. Reviews will sync later.',
              tone: EduNoticeTone.warning,
            ),
          ],
          if (_queuedReviews > 0) ...[
            const SizedBox(height: 8),
            EduNoticeBanner(
              icon: Icons.sync_rounded,
              message:
                  '$_queuedReviews review${_queuedReviews == 1 ? '' : 's'} queued to sync on reconnect.',
            ),
          ],
          if (_decks.length > 1) ...[
            const SizedBox(height: 12),
            SizedBox(
              height: 36,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _decks.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final d = _decks[i];
                  return ChoiceChip(
                    label: Text(
                      d == 'all' ? 'All decks' : d,
                      overflow: TextOverflow.ellipsis,
                    ),
                    selected: _selectedDeck == d,
                    onSelected: (_) => setState(() {
                      _selectedDeck = d;
                      _studyIndex = 0;
                      _showBack = false;
                    }),
                  );
                },
              ),
            ),
          ],
          const SizedBox(height: 14),
          if (_loading)
            const Padding(
              padding: EdgeInsets.symmetric(vertical: 48),
              child: Center(child: CircularProgressIndicator()),
            )
          else if (activeCard == null)
            EduEmptyState(
              icon: Icons.style_outlined,
              title: 'No flashcards yet',
              subtitle:
                  'Generate a deck with AI or add your first card to start spaced repetition.',
              actionLabel: 'Generate with AI',
              onAction: _showGenerateAiSheet,
            )
          else ...[
            Row(
              children: [
                Text(
                  'Card ${(_studyIndex % filtered.length) + 1} of ${filtered.length}',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: context.eduMuted,
                    fontFeatures: AppTheme.tabularNums,
                  ),
                ),
                const Spacer(),
                Text(
                  'Tap card to flip',
                  style: TextStyle(fontSize: 12, color: context.eduMuted),
                ),
              ],
            ),
            const SizedBox(height: 10),
            GestureDetector(
              onTap: () => setState(() => _showBack = !_showBack),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                constraints: const BoxConstraints(minHeight: 230),
                padding: const EdgeInsets.all(22),
                decoration: BoxDecoration(
                  color: _showBack ? context.eduNavy : context.eduSurface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(
                    color: _showBack ? context.eduBrand : context.eduLine,
                    width: _showBack ? 1.5 : 1,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      _showBack ? 'ANSWER' : 'QUESTION',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1.1,
                        color: _showBack
                            ? Colors.white.withValues(alpha: 0.7)
                            : context.eduBrand,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      _showBack ? activeCard.back : activeCard.front,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w600,
                        height: 1.45,
                        color: _showBack ? Colors.white : context.eduText,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 14),
            if (_showBack)
              Row(
                children: [
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: context.eduRed,
                        side: BorderSide(color: context.eduRed),
                      ),
                      onPressed: () => _rateCard(activeCard, 1),
                      child: const Text('Again'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        backgroundColor: context.eduBrand,
                      ),
                      onPressed: () => _rateCard(activeCard, 3),
                      child: const Text('Good'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(
                        foregroundColor: context.eduGreen,
                        side: BorderSide(color: context.eduGreen),
                      ),
                      onPressed: () => _rateCard(activeCard, 5),
                      child: const Text('Easy'),
                    ),
                  ),
                ],
              )
            else
              FilledButton(
                onPressed: () => setState(() => _showBack = true),
                child: const Text('Show answer'),
              ),
          ],
        ],
      ),
    );
  }
}

class _GenerateFlashcardsSheet extends StatefulWidget {
  const _GenerateFlashcardsSheet({required this.onSaved});

  final VoidCallback onSaved;

  @override
  State<_GenerateFlashcardsSheet> createState() =>
      _GenerateFlashcardsSheetState();
}

class _GenerateFlashcardsSheetState extends State<_GenerateFlashcardsSheet> {
  final _topicCtrl = TextEditingController();
  List<FlashcardSuggestion> _suggestions = [];
  List<GeneratedCardPreview> _preview = [];
  String _topicId = 'general';
  bool _generating = false;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    _loadSuggestions();
  }

  @override
  void dispose() {
    _topicCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadSuggestions() async {
    try {
      final list = await context.read<ApiClient>().getFlashcardSuggestions();
      if (!mounted) return;
      setState(() => _suggestions = list);
    } catch (_) {
      // Optional suggestions.
    }
  }

  Future<void> _generate() async {
    final topic = _topicCtrl.text.trim();
    if (topic.length < 2) return;
    FocusScope.of(context).unfocus();
    setState(() => _generating = true);
    try {
      final res = await context
          .read<ApiClient>()
          .generateFlashcards(topic: topic, count: 6);
      if (!mounted) return;
      setState(() {
        _preview = res.cards;
        _topicId = res.topicId;
        _generating = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _generating = false);
      showErrorSnack(context, e.message);
    }
  }

  Future<void> _savePreview() async {
    final auth = context.read<AuthState>();
    if (auth.isDemo) {
      showDemoSnack(context, 'saving generated flashcards');
      return;
    }
    setState(() => _saving = true);
    try {
      await context.read<ApiClient>().saveGeneratedFlashcards(
            topicId: _topicId,
            cards: _preview,
          );
      if (!mounted) return;
      widget.onSaved();
      Navigator.pop(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Saved ${_preview.length} flashcards to deck.')),
      );
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _saving = false);
      showErrorSnack(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDemo = context.watch<AuthState>().isDemo;
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.78,
      minChildSize: 0.45,
      maxChildSize: 0.94,
      builder: (ctx, scrollCtrl) {
        return Padding(
          padding: EdgeInsets.only(
            bottom: MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: Column(
            children: [
              const SizedBox(height: 10),
              Container(
                width: 36,
                height: 4,
                decoration: BoxDecoration(
                  color: ctx.eduLineStrong,
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 14, 20, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Generate flashcards with AI',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                        color: ctx.eduText,
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _topicCtrl,
                      decoration: const InputDecoration(
                        labelText: 'Topic',
                        hintText: 'e.g. SQL Joins, Big-O Notation',
                      ),
                    ),
                    if (_suggestions.isNotEmpty) ...[
                      const SizedBox(height: 8),
                      SizedBox(
                        height: 34,
                        child: ListView.separated(
                          scrollDirection: Axis.horizontal,
                          itemCount: _suggestions.length,
                          separatorBuilder: (_, _) => const SizedBox(width: 6),
                          itemBuilder: (_, i) {
                            final s = _suggestions[i];
                            return ActionChip(
                              label: ConstrainedBox(
                                constraints:
                                    const BoxConstraints(maxWidth: 160),
                                child: Text(
                                  s.topic,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              onPressed: () {
                                _topicCtrl.text = s.topic;
                              },
                            );
                          },
                        ),
                      ),
                    ],
                    const SizedBox(height: 10),
                    FilledButton.icon(
                      onPressed: _generating ? null : _generate,
                      icon: _generating
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : const Icon(Icons.auto_awesome_rounded, size: 18),
                      label: Text(
                        _generating ? 'Generating...' : 'Generate preview',
                      ),
                    ),
                  ],
                ),
              ),
              if (isDemo && _preview.isNotEmpty)
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 20),
                  child: EduNoticeBanner(
                    icon: Icons.info_outline_rounded,
                    message:
                        'Demo preview only — create a free account to save these cards.',
                  ),
                ),
              Expanded(
                child: ListView.separated(
                  controller: scrollCtrl,
                  padding: const EdgeInsets.all(16),
                  itemCount: _preview.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (_, i) {
                    final c = _preview[i];
                    return EduCard(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            c.front,
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: ctx.eduText,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            c.back,
                            style: TextStyle(
                              fontSize: 13.5,
                              color: ctx.eduText2,
                            ),
                          ),
                        ],
                      ),
                    );
                  },
                ),
              ),
              if (_preview.isNotEmpty && !isDemo)
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
                  child: SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: _saving ? null : _savePreview,
                      child: _saving
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Colors.white,
                              ),
                            )
                          : Text('Save ${_preview.length} cards to deck'),
                    ),
                  ),
                ),
            ],
          ),
        );
      },
    );
  }
}

// ============================================================================
// Notes Tab
// ============================================================================
class _NotesTab extends StatefulWidget {
  const _NotesTab();

  @override
  State<_NotesTab> createState() => _NotesTabState();
}

class _NotesTabState extends State<_NotesTab> {
  List<NoteSummary> _notes = [];
  bool _loading = true;
  bool _offline = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    try {
      final notes = await api.getNotes();
      await cache.saveNotes(notes);
      if (!mounted) return;
      setState(() {
        _notes = notes;
        _offline = false;
        _loading = false;
      });
    } on ApiException catch (e) {
      final cached = cache.readNotes();
      if (!mounted) return;
      setState(() {
        _notes = cached;
        _offline = e.isNetworkError;
        _loading = false;
      });
    }
  }

  Future<void> _openNote(NoteSummary summary) async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    NoteDetail? detail;
    try {
      detail = await api.getNoteDetail(summary.id);
      await cache.saveNoteDetail(detail);
    } on ApiException catch (e) {
      detail = cache.readNoteDetail(summary.id);
      if (detail == null && mounted) {
        showErrorSnack(context, e.message);
        return;
      }
    }
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) {
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.78,
          minChildSize: 0.4,
          maxChildSize: 0.94,
          builder: (sheetCtx, scrollCtrl) {
            return Column(
              children: [
                const SizedBox(height: 10),
                Container(
                  width: 36,
                  height: 4,
                  decoration: BoxDecoration(
                    color: sheetCtx.eduLineStrong,
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 14, 20, 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text(
                          detail!.title,
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: sheetCtx.eduText,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: SingleChildScrollView(
                    controller: scrollCtrl,
                    padding: const EdgeInsets.all(20),
                    child: SelectableText(
                      detail.extractedText.isEmpty
                          ? 'No text saved for this note.'
                          : detail.extractedText,
                      style: TextStyle(
                        fontSize: 14.5,
                        height: 1.55,
                        color: sheetCtx.eduText,
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _load,
      child: _loading
          ? const Center(child: CircularProgressIndicator())
          : _notes.isEmpty
              ? ListView(
                  children: const [
                    EduEmptyState(
                      icon: Icons.description_outlined,
                      title: 'No saved notes yet',
                      subtitle:
                          'Upload or paste notes on the web app and read them offline here.',
                    ),
                  ],
                )
              : ListView(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 28),
                  children: [
                    if (_offline) ...[
                      const EduNoticeBanner(
                        icon: Icons.cloud_off_rounded,
                        message: 'Offline mode — showing cached recent notes.',
                        tone: EduNoticeTone.warning,
                      ),
                      const SizedBox(height: 10),
                    ],
                    ..._notes.map(
                      (note) => Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: EduCard(
                          onTap: () => _openNote(note),
                          child: Row(
                            children: [
                              Container(
                                width: 40,
                                height: 40,
                                decoration: BoxDecoration(
                                  color: context.eduBrandSoft,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Icon(
                                  Icons.description_outlined,
                                  size: 20,
                                  color: context.eduBrand,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      note.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 14.5,
                                        fontWeight: FontWeight.w600,
                                        color: context.eduText,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      '${note.subjectId} · ${note.pageCount} page${note.pageCount == 1 ? '' : 's'}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color: context.eduMuted,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              Icon(
                                Icons.chevron_right_rounded,
                                color: context.eduMuted,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
    );
  }
}
