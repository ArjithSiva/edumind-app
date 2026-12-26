import 'package:material_ui/material_ui.dart';
import 'package:flutter/services.dart';
import 'package:flutter_markdown/flutter_markdown.dart';
import 'package:markdown/markdown.dart' as md;
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../state/auth_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class TutorScreen extends StatefulWidget {
  const TutorScreen({super.key});

  @override
  State<TutorScreen> createState() => _TutorScreenState();
}

class _TutorScreenState extends State<TutorScreen> {
  final _inputCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();

  List<TutorSession> _sessions = [];
  List<TutorMessage> _messages = [];
  String? _activeSessionId;
  String? _selectedSubject;
  bool _sending = false;
  bool _loadingSession = false;

  @override
  void initState() {
    super.initState();
    _loadSessions();
  }

  @override
  void dispose() {
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadSessions() async {
    try {
      final sessions = await context.read<ApiClient>().getTutorSessions();
      if (!mounted) return;
      setState(() => _sessions = sessions);
    } catch (_) {
      // Non-fatal on initial load.
    }
  }

  Future<void> _openSession(String sessionId) async {
    setState(() {
      _activeSessionId = sessionId;
      _loadingSession = true;
    });
    try {
      final msgs = await context.read<ApiClient>().getTutorMessages(sessionId);
      if (!mounted) return;
      setState(() {
        _messages = msgs;
        _loadingSession = false;
      });
      _scrollToBottom();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _loadingSession = false);
      showErrorSnack(context, e.message);
    }
  }

  void _newChat() {
    setState(() {
      _activeSessionId = null;
      _messages = [];
    });
  }

  Future<void> _send() async {
    final text = _inputCtrl.text.trim();
    if (text.isEmpty || _sending) return;
    _inputCtrl.clear();
    FocusScope.of(context).unfocus();

    setState(() {
      _sending = true;
      _messages = [
        ..._messages,
        TutorMessage(
          id: 'local-${DateTime.now().microsecondsSinceEpoch}',
          role: 'user',
          content: text,
          createdAt: DateTime.now(),
        ),
      ];
    });
    _scrollToBottom();

    try {
      final res = await context.read<ApiClient>().askTutor(
            question: text,
            sessionId: _activeSessionId,
            subject: _selectedSubject,
          );
      if (!mounted) return;
      setState(() {
        _activeSessionId = res.sessionId;
        _messages = [
          ..._messages,
          TutorMessage(
            id: 'ai-${DateTime.now().microsecondsSinceEpoch}',
            role: 'assistant',
            content: res.answer,
            createdAt: DateTime.now(),
          ),
        ];
        _sending = false;
      });
      _scrollToBottom();
      _loadSessions();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _sending = false);
      showErrorSnack(context, e.message);
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollCtrl.hasClients) {
        _scrollCtrl.animateTo(
          _scrollCtrl.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _openHistorySheet() async {
    await _loadSessions();
    if (!mounted) return;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) {
        return DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.6,
          minChildSize: 0.35,
          maxChildSize: 0.85,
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
                  padding: const EdgeInsets.fromLTRB(20, 12, 12, 8),
                  child: Row(
                    children: [
                      Text(
                        'Chat history',
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                          color: sheetCtx.eduText,
                        ),
                      ),
                      const Spacer(),
                      FilledButton.icon(
                        onPressed: () {
                          Navigator.pop(sheetCtx);
                          _newChat();
                        },
                        icon: const Icon(Icons.add_rounded, size: 18),
                        label: const Text('New chat'),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Expanded(
                  child: _sessions.isEmpty
                      ? const EduEmptyState(
                          icon: Icons.chat_bubble_outline_rounded,
                          title: 'No chats yet',
                          subtitle: 'Ask a study question to start a session.',
                        )
                      : ListView.separated(
                          controller: scrollCtrl,
                          padding: const EdgeInsets.all(14),
                          itemCount: _sessions.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (_, i) {
                            final s = _sessions[i];
                            final active = s.sessionId == _activeSessionId;
                            return EduCard(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 12,
                              ),
                              color: active
                                  ? sheetCtx.eduBrandSoft
                                  : sheetCtx.eduSurface,
                              onTap: () {
                                Navigator.pop(sheetCtx);
                                _openSession(s.sessionId);
                              },
                              child: Row(
                                children: [
                                  Icon(
                                    Icons.chat_bubble_outline_rounded,
                                    size: 18,
                                    color: active
                                        ? sheetCtx.eduBrand
                                        : sheetCtx.eduMuted,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      s.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w600,
                                        color: sheetCtx.eduText,
                                      ),
                                    ),
                                  ),
                                  IconButton(
                                    tooltip: 'Delete chat',
                                    icon: Icon(
                                      Icons.delete_outline_rounded,
                                      size: 18,
                                      color: sheetCtx.eduMuted,
                                    ),
                                    onPressed: () async {
                                      try {
                                        await context
                                            .read<ApiClient>()
                                            .deleteTutorSession(s.sessionId);
                                        if (!mounted || !sheetCtx.mounted) {
                                          return;
                                        }
                                        setState(() {
                                          _sessions.removeWhere(
                                            (x) => x.sessionId == s.sessionId,
                                          );
                                          if (_activeSessionId == s.sessionId) {
                                            _activeSessionId = null;
                                            _messages = [];
                                          }
                                        });
                                        Navigator.pop(sheetCtx);
                                      } on ApiException catch (e) {
                                        if (mounted) {
                                          showErrorSnack(context, e.message);
                                        }
                                      }
                                    },
                                  ),
                                ],
                              ),
                            );
                          },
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
    final subjects = context.watch<AuthState>().user?.subjects ?? const [];

    return Scaffold(
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        title: const Text('AI Tutor'),
        actions: [
          IconButton(
            tooltip: 'Chat history',
            onPressed: _openHistorySheet,
            icon: const Icon(Icons.history_rounded),
          ),
          IconButton(
            tooltip: 'New chat',
            onPressed: _newChat,
            icon: const Icon(Icons.add_comment_outlined),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: Column(
        children: [
          if (subjects.isNotEmpty)
            SizedBox(
              height: 44,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                children: [
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: const Text('All subjects'),
                      selected: _selectedSubject == null,
                      onSelected: (_) =>
                          setState(() => _selectedSubject = null),
                    ),
                  ),
                  ...subjects.map(
                    (s) => Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text(
                          s,
                          overflow: TextOverflow.ellipsis,
                        ),
                        selected: _selectedSubject == s,
                        onSelected: (_) => setState(
                          () => _selectedSubject =
                              _selectedSubject == s ? null : s,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          Expanded(
            child: _loadingSession
                ? const Center(child: CircularProgressIndicator())
                : _messages.isEmpty
                    ? const EduEmptyState(
                        icon: Icons.school_rounded,
                        title: 'Ask anything about your studies',
                        subtitle:
                            'Get clear explanations, step-by-step derivations, and code examples.',
                      )
                    : ListView.builder(
                        controller: _scrollCtrl,
                        padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
                        itemCount: _messages.length + (_sending ? 1 : 0),
                        itemBuilder: (context, index) {
                          if (_sending && index == _messages.length) {
                            return const _TypingBubble();
                          }
                          final msg = _messages[index];
                          final isUser = msg.role == 'user';
                          return _MessageBubble(
                            content: msg.content,
                            isUser: isUser,
                          );
                        },
                      ),
          ),
          // Safe keyboard-aware composer
          Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 12),
            decoration: BoxDecoration(
              color: context.eduSurface,
              border: Border(top: BorderSide(color: context.eduLine)),
            ),
            child: SafeArea(
              top: false,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _inputCtrl,
                      minLines: 1,
                      maxLines: 4,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      decoration: const InputDecoration(
                        hintText: 'Ask your AI Tutor...',
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    tooltip: 'Send',
                    style: IconButton.styleFrom(
                      backgroundColor: context.eduBrand,
                      foregroundColor: Colors.white,
                      minimumSize: const Size(44, 44),
                    ),
                    onPressed: _sending ? null : _send,
                    icon: const Icon(Icons.arrow_upward_rounded),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({required this.content, required this.isUser});

  final String content;
  final bool isUser;

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        constraints: BoxConstraints(
          maxWidth: MediaQuery.of(context).size.width * 0.86,
        ),
        decoration: BoxDecoration(
          color: isUser ? context.eduBrand : context.eduSurface,
          borderRadius: BorderRadius.circular(14),
          border: isUser ? null : Border.all(color: context.eduLine),
        ),
        child: isUser
            ? SelectableText(
                content,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 14.5,
                  height: 1.4,
                ),
              )
            : Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  MarkdownBody(
                    data: content,
                    selectable: true,
                    builders: {
                      'pre': _ScrollableCodeBuilder(context),
                    },
                    styleSheet: MarkdownStyleSheet(
                      p: TextStyle(
                        color: context.eduText,
                        fontSize: 14.5,
                        height: 1.45,
                      ),
                      h1: TextStyle(
                        color: context.eduText,
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                      h2: TextStyle(
                        color: context.eduText,
                        fontSize: 16,
                        fontWeight: FontWeight.w700,
                      ),
                      h3: TextStyle(
                        color: context.eduText,
                        fontSize: 15,
                        fontWeight: FontWeight.w600,
                      ),
                      code: TextStyle(
                        color: context.eduBrand,
                        backgroundColor: context.eduBrandSoft,
                        fontFamily: 'monospace',
                        fontSize: 13,
                      ),
                      blockquoteDecoration: BoxDecoration(
                        border: Border(
                          left: BorderSide(color: context.eduBrand, width: 3),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Align(
                    alignment: Alignment.centerRight,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(6),
                      onTap: () {
                        Clipboard.setData(ClipboardData(text: content));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(
                            content: Text('Answer copied to clipboard'),
                          ),
                        );
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 4,
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              Icons.copy_rounded,
                              size: 14,
                              color: context.eduMuted,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              'Copy',
                              style: TextStyle(
                                fontSize: 12,
                                color: context.eduMuted,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _ScrollableCodeBuilder extends MarkdownElementBuilder {
  _ScrollableCodeBuilder(this.context);

  final BuildContext context;

  @override
  Widget? visitElementAfter(md.Element element, TextStyle? preferredStyle) {
    final code = element.textContent;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.symmetric(vertical: 6),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: context.eduCodeBg,
        borderRadius: BorderRadius.circular(10),
      ),
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: SelectableText(
          code.trimRight(),
          style: TextStyle(
            color: context.eduCodeText,
            fontFamily: 'monospace',
            fontSize: 12.5,
            height: 1.45,
          ),
        ),
      ),
    );
  }
}

class _TypingBubble extends StatelessWidget {
  const _TypingBubble();

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
        decoration: BoxDecoration(
          color: context.eduSurface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: context.eduLine),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(
              width: 14,
              height: 14,
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
            const SizedBox(width: 8),
            Text(
              'Thinking...',
              style: TextStyle(color: context.eduMuted, fontSize: 13.5),
            ),
          ],
        ),
      ),
    );
  }
}
