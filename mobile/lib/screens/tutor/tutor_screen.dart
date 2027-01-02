import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:record/record.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/tutor_models.dart';
import '../../services/tutor_speech_service.dart';
import '../../services/tutor_sse_parser.dart';
import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/markdown_math_view.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';
import 'tutor_sessions_sheet.dart';

const int _maxAudioBytes = 2 * 1024 * 1024;
const int _maxRecordingSeconds = 60;

class TutorScreen extends ConsumerStatefulWidget {
  const TutorScreen({super.key});

  @override
  ConsumerState<TutorScreen> createState() => _TutorScreenState();
}

class _TutorScreenState extends ConsumerState<TutorScreen>
    with WidgetsBindingObserver {
  final _inputCtrl = TextEditingController();
  final _scrollCtrl = ScrollController();
  final _speech = TutorSpeechService();
  final _recorder = AudioRecorder();

  final List<TutorMessage> _messages = [];
  String? _sessionId;
  String? _error;
  bool _streaming = false;
  bool _recording = false;
  bool _transcribing = false;
  bool _speaking = false;
  bool _handsFree = false;
  int? _speakingIndex;
  int _recordSeconds = 0;
  Timer? _recordTimer;
  String? _recordingPath;
  CancelToken? _streamCancel;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _stopAllMedia();
    _inputCtrl.dispose();
    _scrollCtrl.dispose();
    _recorder.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      _stopAllMedia();
    }
  }

  void _stopAllMedia() {
    _streamCancel?.cancel();
    _recordTimer?.cancel();
    if (_recording) {
      _recorder.stop().catchError((_) => null);
      _recording = false;
    }
    _speech.stop();
    _speaking = false;
    _speakingIndex = null;
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollCtrl.hasClients) return;
      _scrollCtrl.animateTo(
        _scrollCtrl.position.maxScrollExtent,
        duration: const Duration(milliseconds: 160),
        curve: Curves.easeOut,
      );
    });
  }

  void _newChat() {
    _stopAllMedia();
    setState(() {
      _sessionId = null;
      _messages.clear();
      _error = null;
      _streaming = false;
    });
  }

  Future<void> _loadSession(String sessionId) async {
    _stopAllMedia();
    setState(() {
      _error = null;
      _streaming = false;
      _sessionId = sessionId;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>(
            '/tutor/sessions/$sessionId',
          );
      final raw = res.data?['messages'];
      if (!mounted) return;
      setState(() {
        _messages
          ..clear()
          ..addAll(
            raw is List
                ? raw.whereType<Map<String, dynamic>>().map(TutorMessage.fromJson)
                : const [],
          );
      });
      _scrollToBottom();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not load chat history.'));
    }
  }

  Future<void> _send(String rawQuestion, {bool appendUser = true}) async {
    final question = rawQuestion.trim();
    if (question.isEmpty || _streaming) return;

    await _speech.stop();
    if (mounted) {
      setState(() {
        _speaking = false;
        _speakingIndex = null;
        _error = null;
        _streaming = true;
        if (appendUser) {
          _messages.add(TutorMessage(role: 'user', content: question));
          _inputCtrl.clear();
        }
        _messages.add(const TutorMessage(role: 'assistant', content: '', streaming: true));
      });
    }
    _scrollToBottom();

    final cancelToken = CancelToken();
    _streamCancel = cancelToken;
    final assistantIdx = _messages.length - 1;
    var accumulated = '';
    String? provider;
    String? model;
    String? source;
    String? messageId;
    var resources = const <TutorResource>[];

    try {
      final client = ref.read(apiClientProvider);
      final res = await client.dio.post<ResponseBody>(
        '/tutor/ask/stream',
        data: {
          'question': question,
          if (_sessionId != null) 'sessionId': _sessionId,
        },
        options: Options(
          responseType: ResponseType.stream,
          receiveTimeout: Duration.zero,
          headers: const {'Accept': 'text/event-stream'},
        ),
        cancelToken: cancelToken,
      );

      final body = res.data;
      if (body == null) throw Exception('Empty stream response');

      await for (final evt in parseSseByteStream(body.stream)) {
        if (!mounted) break;
        Map<String, dynamic>? payload;
        try {
          final decoded = jsonDecode(evt.data);
          if (decoded is Map<String, dynamic>) payload = decoded;
        } catch (_) {}

        if (evt.event == 'meta' && payload != null) {
          _sessionId = payload['sessionId']?.toString() ?? _sessionId;
          provider = payload['provider']?.toString() ?? provider;
          model = payload['model']?.toString() ?? model;
        } else if (evt.event == 'delta' && payload != null) {
          accumulated += (payload['text'] ?? '').toString();
          setState(() {
            _messages[assistantIdx] = _messages[assistantIdx].copyWith(
              content: accumulated,
              provider: provider,
              model: model,
              streaming: true,
            );
          });
          _scrollToBottom();
        } else if (evt.event == 'done' && payload != null) {
          _sessionId = payload['sessionId']?.toString() ?? _sessionId;
          messageId = payload['messageId']?.toString();
          source = payload['source']?.toString();
          provider = payload['provider']?.toString() ?? provider;
          model = payload['model']?.toString() ?? model;
          final rawRes = payload['resources'];
          if (rawRes is List) {
            resources = rawRes
                .whereType<Map<String, dynamic>>()
                .map(TutorResource.fromJson)
                .toList();
          }
        } else if (evt.event == 'error') {
          throw Exception(payload?['message']?.toString() ?? 'AI stream failed.');
        }
      }

      if (!mounted) return;
      setState(() {
        _streaming = false;
        _messages[assistantIdx] = _messages[assistantIdx].copyWith(
          id: messageId,
          content: accumulated,
          provider: provider,
          model: model,
          source: source,
          resources: resources,
          streaming: false,
        );
      });

      if (_handsFree && accumulated.trim().isNotEmpty && source != 'offtopic') {
        await _speakMessage(assistantIdx, accumulated, restartMicAfter: true);
      }
    } on DioException catch (e) {
      if (!mounted) return;
      if (e.type == DioExceptionType.cancel) {
        setState(() {
          _streaming = false;
          _messages[assistantIdx] = _messages[assistantIdx].copyWith(
            content: accumulated,
            streaming: false,
            stopped: true,
          );
        });
        return;
      }
      setState(() {
        _streaming = false;
        _error = extractApiError(e, 'Stream failed. Please retry.');
        if (accumulated.isEmpty) {
          _messages.removeAt(assistantIdx);
        } else {
          _messages[assistantIdx] = _messages[assistantIdx].copyWith(
            streaming: false,
            stopped: true,
          );
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _streaming = false;
        _error = e.toString().replaceFirst('Exception: ', '');
        if (accumulated.isEmpty) {
          _messages.removeAt(assistantIdx);
        } else {
          _messages[assistantIdx] = _messages[assistantIdx].copyWith(
            streaming: false,
            stopped: true,
          );
        }
      });
    } finally {
      _streamCancel = null;
    }
  }

  void _stopStreaming() {
    _streamCancel?.cancel('Stopped by user');
  }

  void _regenerate() {
    if (_streaming) return;
    final lastUser = _messages.lastIndexWhere((m) => m.isUser);
    if (lastUser == -1) return;
    final question = _messages[lastUser].content;
    setState(() {
      if (_messages.isNotEmpty && !_messages.last.isUser) {
        _messages.removeLast();
      }
    });
    _send(question, appendUser: false);
  }

  Future<void> _rateMessage(int index, String value) async {
    final msg = _messages[index];
    if (msg.id == null) return;
    final next = msg.feedback == value ? null : value;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/tutor/messages/${msg.id}/feedback',
        data: {'feedback': next ?? 'none'},
      );
      if (!mounted) return;
      setState(() {
        _messages[index] = msg.copyWith(feedback: next);
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not save rating.'));
    }
  }

  Future<void> _speakMessage(
    int index,
    String text, {
    bool restartMicAfter = false,
  }) async {
    if (_speaking && _speakingIndex == index) {
      await _speech.stop();
      if (mounted) {
        setState(() {
          _speaking = false;
          _speakingIndex = null;
        });
      }
      return;
    }

    if (_recording) {
      await _stopRecordingAndTranscribe(cancel: true);
    }

    setState(() {
      _speaking = true;
      _speakingIndex = index;
    });

    await _speech.speakMarkdown(
      text,
      onComplete: () {
        if (!mounted) return;
        setState(() {
          _speaking = false;
          _speakingIndex = null;
        });
        if (restartMicAfter && _handsFree && !_streaming && !_recording) {
          _startRecording();
        }
      },
    );
  }

  Future<void> _toggleMic() async {
    if (_recording) {
      await _stopRecordingAndTranscribe();
    } else {
      await _startRecording();
    }
  }

  Future<void> _startRecording() async {
    if (_transcribing || _streaming) return;
    await _speech.stop();
    try {
      final hasPerm = await _recorder.hasPermission();
      if (!hasPerm) {
        if (!mounted) return;
        setState(() => _error = 'Microphone permission is required for voice input.');
        return;
      }
      final dir = await getTemporaryDirectory();
      final path = '${dir.path}/tutor_voice_${DateTime.now().millisecondsSinceEpoch}.m4a';
      _recordingPath = path;
      await _recorder.start(
        const RecordConfig(
          encoder: AudioEncoder.aacLc,
          numChannels: 1,
          sampleRate: 16000,
          bitRate: 32000,
        ),
        path: path,
      );
      if (!mounted) return;
      setState(() {
        _recording = true;
        _recordSeconds = 0;
        _speaking = false;
        _speakingIndex = null;
        _error = null;
      });
      _recordTimer?.cancel();
      _recordTimer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (!mounted) return;
        setState(() => _recordSeconds += 1);
        if (_recordSeconds >= _maxRecordingSeconds) {
          _stopRecordingAndTranscribe();
        }
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = 'Could not start microphone recording.');
    }
  }

  Future<void> _stopRecordingAndTranscribe({bool cancel = false}) async {
    _recordTimer?.cancel();
    String? path;
    try {
      path = await _recorder.stop();
    } catch (_) {
      path = _recordingPath;
    }
    if (mounted) {
      setState(() {
        _recording = false;
        _recordSeconds = 0;
      });
    }
    if (path == null || path.isEmpty) return;

    final file = File(path);
    try {
      if (cancel || !await file.exists()) return;
      final bytes = await file.readAsBytes();
      if (bytes.isEmpty) return;
      if (bytes.length > _maxAudioBytes) {
        if (!mounted) return;
        setState(() => _error = 'Recording exceeded the 2 MB limit (max 60s).');
        return;
      }

      if (mounted) setState(() => _transcribing = true);
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/voice/transcribe',
        data: Stream.fromIterable([bytes]),
        options: Options(
          headers: {
            Headers.contentTypeHeader: 'audio/mp4',
            Headers.contentLengthHeader: bytes.length,
          },
        ),
      );
      final text = (res.data?['text'] ?? '').toString().trim();
      if (!mounted) return;
      if (text.isEmpty) {
        setState(() => _error = 'Could not hear any speech. Try again.');
        return;
      }
      if (_handsFree) {
        await _send(text);
      } else {
        final existing = _inputCtrl.text.trim();
        _inputCtrl.text = existing.isEmpty ? text : '$existing $text';
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Voice transcription failed.'));
    } finally {
      try {
        if (await file.exists()) await file.delete();
      } catch (_) {}
      _recordingPath = null;
      if (mounted) setState(() => _transcribing = false);
    }
  }

  void _openSessions() {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => TutorSessionsSheet(
        activeSessionId: _sessionId,
        onSelect: _loadSession,
        onNewChat: _newChat,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  'AI Tutor',
                  style: Theme.of(context).textTheme.headlineMedium,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              IconButton(
                tooltip: 'Saved chats',
                onPressed: _openSessions,
                icon: const Icon(LucideIcons.history, size: 20),
              ),
              IconButton(
                tooltip: 'New chat',
                onPressed: _newChat,
                icon: const Icon(LucideIcons.squarePen, size: 20),
              ),
            ],
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
          child: Row(
            children: [
              const ModelPickerChip(capability: 'chat'),
              const SizedBox(width: 8),
              FilterChip(
                label: const Text('Hands-free'),
                avatar: Icon(
                  LucideIcons.headphones,
                  size: 14,
                  color: _handsFree ? t.brand : t.textMuted,
                ),
                selected: _handsFree,
                onSelected: (v) {
                  setState(() => _handsFree = v);
                  if (!v) {
                    _speech.stop();
                    if (_recording) _stopRecordingAndTranscribe(cancel: true);
                  }
                },
              ),
            ],
          ),
        ),
        const Divider(),
        Expanded(
          child: _messages.isEmpty
              ? ListView(
                  padding: const EdgeInsets.all(16),
                  children: const [
                    EmptyStateView(
                      icon: LucideIcons.bookOpen,
                      title: 'Ask anything',
                      message: 'Concepts, derivations, code, or exam prep — streamed live with LaTeX and voice.',
                    ),
                    SizedBox(height: 12),
                    AiDataNotice(compact: true),
                  ],
                )
              : ListView.builder(
                  controller: _scrollCtrl,
                  padding: const EdgeInsets.all(12),
                  itemCount: _messages.length,
                  itemBuilder: (context, index) {
                    final msg = _messages[index];
                    final isLast = index == _messages.length - 1;
                    return _MessageBubble(
                      message: msg,
                      isSpeaking: _speaking && _speakingIndex == index,
                      canRegenerate: !msg.isUser && isLast && !_streaming,
                      onCopy: () {
                        Clipboard.setData(ClipboardData(text: msg.displayContent));
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Copied response')),
                        );
                      },
                      onSpeak: () => _speakMessage(index, msg.displayContent),
                      onRate: (val) => _rateMessage(index, val),
                      onRegenerate: _regenerate,
                    );
                  },
                ),
        ),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 8),
            child: ErrorBanner(message: _error!),
          ),
        Container(
          padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
          decoration: BoxDecoration(
            color: t.surface,
            border: Border(top: BorderSide(color: t.border, width: 1)),
          ),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              IconButton(
                tooltip: _recording ? 'Stop recording' : 'Voice input',
                onPressed: _transcribing || _streaming ? null : _toggleMic,
                icon: Icon(
                  _recording ? LucideIcons.square : LucideIcons.mic,
                  size: 20,
                  color: _recording ? t.danger : t.textSecondary,
                ),
              ),
              Expanded(
                child: TextField(
                  controller: _inputCtrl,
                  minLines: 1,
                  maxLines: 4,
                  textInputAction: TextInputAction.newline,
                  decoration: InputDecoration(
                    hintText: _recording
                        ? 'Listening... ${_recordSeconds}s / ${_maxRecordingSeconds}s'
                        : _transcribing
                            ? 'Transcribing...'
                            : 'Ask the tutor...',
                    contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                  ),
                ),
              ),
              const SizedBox(width: 6),
              if (_streaming)
                FilledButton(
                  onPressed: _stopStreaming,
                  style: FilledButton.styleFrom(
                    backgroundColor: t.danger,
                    foregroundColor: Colors.white,
                    minimumSize: const Size(44, 44),
                    padding: EdgeInsets.zero,
                  ),
                  child: const Icon(LucideIcons.square, size: 16),
                )
              else
                FilledButton(
                  onPressed: _recording || _transcribing ? null : () => _send(_inputCtrl.text),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(44, 44),
                    padding: EdgeInsets.zero,
                  ),
                  child: const Icon(LucideIcons.send, size: 18),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

class _MessageBubble extends StatelessWidget {
  const _MessageBubble({
    required this.message,
    required this.isSpeaking,
    required this.canRegenerate,
    required this.onCopy,
    required this.onSpeak,
    required this.onRate,
    required this.onRegenerate,
  });

  final TutorMessage message;
  final bool isSpeaking;
  final bool canRegenerate;
  final VoidCallback onCopy;
  final VoidCallback onSpeak;
  final void Function(String) onRate;
  final VoidCallback onRegenerate;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;

    if (message.isUser) {
      return Align(
        alignment: Alignment.centerRight,
        child: Container(
          margin: const EdgeInsets.only(bottom: 10, left: 40),
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
          decoration: BoxDecoration(
            color: t.brand,
            borderRadius: BorderRadius.circular(14),
          ),
          child: Text(
            message.content,
            style: const TextStyle(color: Colors.white, fontSize: 14.5, height: 1.4),
          ),
        ),
      );
    }

    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      child: SurfaceCard(
        color: message.isOfftopic ? t.background : t.surface,
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            if (message.isOfftopic) ...[
              const SoftBadge(label: 'Off-topic guard', icon: LucideIcons.info),
              const SizedBox(height: 8),
            ],
            if (message.streaming && message.content.isEmpty)
              const Column(
                children: [
                  SkeletonBox(height: 12),
                  SizedBox(height: 8),
                  SkeletonBox(height: 12, width: 180),
                ],
              )
            else
              MarkdownMathView(data: message.displayContent),
            if (message.stopped) ...[
              const SizedBox(height: 6),
              Text('Stopped early', style: Theme.of(context).textTheme.bodySmall),
            ],
            if (message.resources.isNotEmpty) ...[
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: message.resources.map((r) {
                  return ActionChip(
                    avatar: const Icon(LucideIcons.externalLink, size: 13),
                    label: Text(r.title, maxLines: 1, overflow: TextOverflow.ellipsis),
                    onPressed: () {
                      final uri = Uri.tryParse(r.url);
                      if (uri != null &&
                          (uri.scheme == 'https' || uri.scheme == 'http') &&
                          uri.host.isNotEmpty) {
                        launchUrl(uri, mode: LaunchMode.externalApplication);
                      }
                    },
                  );
                }).toList(),
              ),
            ],
            if (!message.streaming && message.content.isNotEmpty) ...[
              const SizedBox(height: 8),
              Wrap(
                spacing: 2,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  IconButton(
                    tooltip: 'Copy',
                    visualDensity: VisualDensity.compact,
                    onPressed: onCopy,
                    icon: Icon(LucideIcons.copy, size: 15, color: t.textMuted),
                  ),
                  IconButton(
                    tooltip: isSpeaking ? 'Stop reading' : 'Read aloud',
                    visualDensity: VisualDensity.compact,
                    onPressed: onSpeak,
                    icon: Icon(
                      isSpeaking ? LucideIcons.volumeX : LucideIcons.volume2,
                      size: 15,
                      color: isSpeaking ? t.brand : t.textMuted,
                    ),
                  ),
                  if (message.id != null) ...[
                    IconButton(
                      tooltip: 'Helpful',
                      visualDensity: VisualDensity.compact,
                      onPressed: () => onRate('up'),
                      icon: Icon(
                        LucideIcons.thumbsUp,
                        size: 15,
                        color: message.feedback == 'up' ? t.success : t.textMuted,
                      ),
                    ),
                    IconButton(
                      tooltip: 'Not helpful',
                      visualDensity: VisualDensity.compact,
                      onPressed: () => onRate('down'),
                      icon: Icon(
                        LucideIcons.thumbsDown,
                        size: 15,
                        color: message.feedback == 'down' ? t.danger : t.textMuted,
                      ),
                    ),
                  ],
                  if (canRegenerate)
                    IconButton(
                      tooltip: 'Regenerate',
                      visualDensity: VisualDensity.compact,
                      onPressed: onRegenerate,
                      icon: Icon(LucideIcons.refreshCw, size: 15, color: t.textMuted),
                    ),
                  if (message.model != null && message.model!.isNotEmpty)
                    Padding(
                      padding: const EdgeInsets.only(left: 6),
                      child: Text(
                        message.model!,
                        style: AppTheme.mono(context, fontSize: 10.5, color: t.textMuted),
                      ),
                    ),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}
