import 'dart:convert';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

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

// 2.7 MB raw -> ~3.6 MB base64 (safely under server 4 MB / Vercel 4.5 MB cap).
const int _maxRawUploadBytes = 2700 * 1024;

class NotesTab extends ConsumerStatefulWidget {
  const NotesTab({super.key});

  @override
  ConsumerState<NotesTab> createState() => _NotesTabState();
}

class _NotesTabState extends ConsumerState<NotesTab> {
  final _titleCtrl = TextEditingController();
  final _pasteCtrl = TextEditingController();
  final _reviewCtrl = TextEditingController();
  final _picker = ImagePicker();

  bool _extracting = false;
  bool _saving = false;
  bool _inReview = false;
  int _pageCount = 1;
  String _sourceKind = 'paste';
  String? _error;
  String? _status;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _pasteCtrl.dispose();
    _reviewCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickPdf() async {
    setState(() {
      _error = null;
      _status = null;
    });
    try {
      final files = await FilePicker.pickFiles(
        type: FileType.custom,
        allowedExtensions: const ['pdf'],
      );
      if (files.isEmpty) return;
      final file = files.first;
      final path = file.path;
      if (path == null) {
        setState(() => _error = 'Could not read selected PDF.');
        return;
      }
      final bytes = await File(path).readAsBytes();
      if (bytes.length > _maxRawUploadBytes) {
        setState(() => _error = 'PDF exceeds the 2.7 MB limit (base64 overhead cap). Split or compress it first.');
        return;
      }
      final title = _titleCtrl.text.trim().isEmpty
          ? file.name.replaceAll(RegExp(r'\.pdf$', caseSensitive: false), '')
          : _titleCtrl.text.trim();
      _titleCtrl.text = title;
      await _extractFromFile(
        title: title,
        name: file.name,
        mimeType: 'application/pdf',
        bytes: bytes,
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Could not open PDF picker.');
    }
  }

  Future<void> _pickImage(ImageSource source) async {
    setState(() {
      _error = null;
      _status = null;
    });
    try {
      final xfile = await _picker.pickImage(
        source: source,
        maxWidth: 1600,
        maxHeight: 1600,
        imageQuality: 78,
      );
      if (xfile == null) return;
      final bytes = await xfile.readAsBytes();
      if (bytes.length > _maxRawUploadBytes) {
        setState(() => _error = 'Image exceeds the 2.7 MB limit. Try a tighter crop.');
        return;
      }
      final title = _titleCtrl.text.trim().isEmpty ? 'Scanned note' : _titleCtrl.text.trim();
      _titleCtrl.text = title;
      await _extractFromFile(
        title: title,
        name: xfile.name.isEmpty ? 'scan.jpg' : xfile.name,
        mimeType: 'image/jpeg',
        bytes: bytes,
      );
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not capture or select image.');
    }
  }

  Future<void> _extractFromFile({
    required String title,
    required String name,
    required String mimeType,
    required List<int> bytes,
  }) async {
    setState(() {
      _extracting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/notes/extract',
        data: {
          'title': title,
          'subjectId': 'general',
          'pastedText': '',
          'files': [
            {
              'name': name,
              'mimeType': mimeType,
              'base64': base64Encode(bytes),
            },
          ],
        },
      );
      final data = res.data!;
      setState(() {
        _reviewCtrl.text = (data['extractedText'] ?? '').toString();
        _pageCount = (data['pageCount'] as num?)?.toInt() ?? 1;
        _sourceKind = (data['sourceKind'] ?? (mimeType == 'application/pdf' ? 'pdf' : 'image')).toString();
        _inReview = true;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not extract text from file.'));
    } finally {
      if (mounted) setState(() => _extracting = false);
    }
  }

  void _reviewPastedText() {
    final pasted = _pasteCtrl.text.trim();
    if (pasted.length < 15) {
      setState(() => _error = 'Paste at least 15 characters of study notes.');
      return;
    }
    if (_titleCtrl.text.trim().isEmpty) _titleCtrl.text = 'Pasted note';
    setState(() {
      _error = null;
      _reviewCtrl.text = pasted;
      _pageCount = 1;
      _sourceKind = 'paste';
      _inReview = true;
    });
  }

  Future<void> _saveReviewedNote() async {
    final text = _reviewCtrl.text.trim();
    final title = _titleCtrl.text.trim().isEmpty ? 'Study note' : _titleCtrl.text.trim();
    if (text.length < 10) {
      setState(() => _error = 'Reviewed text is too short to save.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/notes/sources',
        data: {
          'title': title,
          'subjectId': 'general',
          'extractedText': text,
          'pageCount': _pageCount,
          'sourceKind': _sourceKind,
        },
      );
      _titleCtrl.clear();
      _pasteCtrl.clear();
      _reviewCtrl.clear();
      ref.invalidate(notesListProvider);
      if (!mounted) return;
      setState(() {
        _inReview = false;
        _status = 'Note saved! Tap it below to generate summaries, flashcards, or exam questions.';
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not save note.'));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteNote(NoteSourceItem note) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/notes/${note.id}');
      ref.invalidate(notesListProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete note.'));
    }
  }

  void _openNoteDetail(NoteSourceItem note) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _NoteDetailSheet(note: note),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final asyncNotes = ref.watch(notesListProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(notesListProvider);
        await ref.read(notesListProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          if (_error != null) ...[
            ErrorBanner(message: _error!),
            const SizedBox(height: 12),
          ],
          if (_status != null) ...[
            SurfaceCard(
              color: t.successSoft,
              borderColor: t.success.withValues(alpha: 0.28),
              padding: const EdgeInsets.all(12),
              child: Text(_status!, style: TextStyle(color: t.success, fontSize: 13.5)),
            ),
            const SizedBox(height: 12),
          ],
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text(
                      _inReview ? 'Review extracted text' : 'Add smart notes',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const ModelPickerChip(),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _titleCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Note title',
                    hintText: 'e.g. OS Scheduling Algorithms',
                  ),
                ),
                const SizedBox(height: 10),
                if (_inReview) ...[
                  TextField(
                    controller: _reviewCtrl,
                    maxLines: 7,
                    decoration: const InputDecoration(
                      labelText: 'Edit text before saving',
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: _saving ? null : () => setState(() => _inReview = false),
                          child: const Text('Back'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton(
                          onPressed: _saving ? null : _saveReviewedNote,
                          child: Text(_saving ? 'Saving...' : 'Save note'),
                        ),
                      ),
                    ],
                  ),
                ] else ...[
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _extracting ? null : _pickPdf,
                        icon: const Icon(LucideIcons.fileUp, size: 16),
                        label: const Text('PDF'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _extracting ? null : () => _pickImage(ImageSource.camera),
                        icon: const Icon(LucideIcons.camera, size: 16),
                        label: const Text('Scan'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _extracting ? null : () => _pickImage(ImageSource.gallery),
                        icon: const Icon(LucideIcons.image, size: 16),
                        label: const Text('Gallery'),
                      ),
                    ],
                  ),
                  if (_extracting) ...[
                    const SizedBox(height: 10),
                    const SkeletonBox(height: 14),
                    const SizedBox(height: 6),
                    Text('Extracting text...', style: Theme.of(context).textTheme.bodySmall),
                  ],
                  const SizedBox(height: 10),
                  TextField(
                    controller: _pasteCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Or paste study text',
                      hintText: 'Paste lecture notes or textbook excerpts...',
                    ),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _extracting ? null : _reviewPastedText,
                    child: const Text('Review pasted text'),
                  ),
                ],
                const SizedBox(height: 8),
                const AiDataNotice(compact: true),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Text('Saved notes', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          asyncNotes.when(
            loading: () => const Column(
              children: [SkeletonBox(height: 64), SizedBox(height: 8), SkeletonBox(height: 64)],
            ),
            error: (_, _) => ErrorBanner(
              message: 'Could not load saved notes.',
              onRetry: () => ref.invalidate(notesListProvider),
            ),
            data: (data) {
              if (data.items.isEmpty) {
                return const EmptyStateView(
                  icon: LucideIcons.fileText,
                  title: 'No notes yet',
                  message: 'Upload a PDF (<= 2.7 MB), scan a page, or paste text above.',
                );
              }
              return Column(
                children: data.items.map((note) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SurfaceCard(
                      onTap: () => _openNoteDetail(note),
                      padding: const EdgeInsets.fromLTRB(14, 10, 6, 10),
                      child: Row(
                        children: [
                          Icon(LucideIcons.fileText, size: 18, color: t.brand),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  note.title,
                                  style: Theme.of(context).textTheme.titleSmall,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                                Text(
                                  '${note.sourceKind.toUpperCase()} · ${note.pageCount}p',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            tooltip: 'Delete note',
                            onPressed: () => _deleteNote(note),
                            icon: Icon(LucideIcons.trash2, size: 16, color: t.textMuted),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _NoteDetailSheet extends ConsumerStatefulWidget {
  const _NoteDetailSheet({required this.note});

  final NoteSourceItem note;

  @override
  ConsumerState<_NoteDetailSheet> createState() => _NoteDetailSheetState();
}

class _NoteDetailSheetState extends ConsumerState<_NoteDetailSheet> {
  List<NoteArtefactItem> _artefacts = const [];
  bool _loading = true;
  String? _generatingKind;
  String? _error;
  String? _status;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>(
            '/notes/${widget.note.id}',
          );
      final raw = res.data?['artefacts'];
      if (!mounted) return;
      setState(() {
        _artefacts = raw is List
            ? raw.whereType<Map<String, dynamic>>().map(NoteArtefactItem.fromJson).toList()
            : const [];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = extractApiError(e, 'Could not load note details.');
        _loading = false;
      });
    }
  }

  Future<void> _generate(String kind) async {
    setState(() {
      _generatingKind = kind;
      _error = null;
      _status = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/notes/${widget.note.id}/generate',
        data: {'kind': kind},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Generation failed.'));
    } finally {
      if (mounted) setState(() => _generatingKind = null);
    }
  }

  Future<void> _importFlashcards(String artefactId) async {
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/flashcards/from-note/$artefactId',
          );
      final count = (res.data?['imported'] as num?)?.toInt() ?? 0;
      ref.invalidate(flashcardsProvider);
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = 'Added $count flashcards to your deck.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not import flashcards.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    const kinds = [
      ('summary', 'Summary'),
      ('keyPoints', 'Key Points'),
      ('glossary', 'Glossary'),
      ('flashcards', 'Flashcards'),
      ('examQuestions', 'Exam Qs'),
    ];

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, scrollController) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(widget.note.title, style: Theme.of(context).textTheme.titleLarge),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: kinds.map((k) {
                  final busy = _generatingKind == k.$1;
                  return ActionChip(
                    label: Text(busy ? '${k.$2}...' : k.$2),
                    onPressed: _generatingKind != null ? null : () => _generate(k.$1),
                  );
                }).toList(),
              ),
              const SizedBox(height: 10),
              if (_error != null) ...[ErrorBanner(message: _error!), const SizedBox(height: 8)],
              if (_status != null) ...[
                Text(_status!, style: TextStyle(color: t.success, fontSize: 13)),
                const SizedBox(height: 8),
              ],
              Expanded(
                child: _loading
                    ? const Column(children: [SkeletonBox(height: 80), SizedBox(height: 8), SkeletonBox(height: 80)])
                    : _artefacts.isEmpty
                        ? const EmptyStateView(
                            icon: LucideIcons.sparkles,
                            title: 'No generated artefacts yet',
                            message: 'Tap Summary, Key Points, Glossary, Flashcards, or Exam Qs above.',
                          )
                        : ListView.separated(
                            controller: scrollController,
                            itemCount: _artefacts.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 10),
                            itemBuilder: (context, index) {
                              final a = _artefacts[index];
                              return SurfaceCard(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      children: [
                                        SoftBadge(label: a.kind),
                                        const Spacer(),
                                        if (a.kind == 'flashcards')
                                          TextButton.icon(
                                            onPressed: () => _importFlashcards(a.id),
                                            icon: const Icon(LucideIcons.plus, size: 14),
                                            label: const Text('Add to deck'),
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    MarkdownMathView(data: a.toReadableMarkdown()),
                                  ],
                                ),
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
