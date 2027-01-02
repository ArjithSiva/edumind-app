import 'package:flutter/services.dart';
import 'package:flutter_markdown_plus/flutter_markdown_plus.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../theme/app_theme.dart';
import '../theme/app_tokens.dart';

/// Renders Markdown prose, copyable fenced code blocks, and resilient LaTeX
/// (`$$...$$` display blocks) so incomplete mid-stream formulas never throw.
class MarkdownMathView extends StatelessWidget {
  const MarkdownMathView({super.key, required this.data});

  final String data;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final segments = _splitDisplayMath(data);

    final styleSheet = MarkdownStyleSheet(
      p: Theme.of(context).textTheme.bodyMedium?.copyWith(color: t.textPrimary, height: 1.52),
      h1: Theme.of(context).textTheme.headlineSmall?.copyWith(color: t.textPrimary),
      h2: Theme.of(context).textTheme.titleLarge?.copyWith(color: t.textPrimary),
      h3: Theme.of(context).textTheme.titleMedium?.copyWith(color: t.textPrimary),
      strong: TextStyle(fontWeight: FontWeight.w700, color: t.textPrimary),
      em: TextStyle(fontStyle: FontStyle.italic, color: t.textPrimary),
      listBullet: TextStyle(color: t.textSecondary),
      code: AppTheme.mono(context, fontSize: 12.5, color: t.brand),
      codeblockDecoration: BoxDecoration(
        color: t.background,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: t.border),
      ),
      blockquoteDecoration: BoxDecoration(
        color: t.background,
        borderRadius: BorderRadius.circular(8),
        border: Border.all(color: t.border),
      ),
      a: TextStyle(color: t.brand, decoration: TextDecoration.underline),
    );

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: segments.map((seg) {
        if (seg.isMath) {
          return Container(
            margin: const EdgeInsets.symmetric(vertical: 6),
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: t.background,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: t.border),
            ),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Math.tex(
                seg.content,
                textStyle: TextStyle(fontSize: 15, color: t.textPrimary),
                onErrorFallback: (_) => Text(
                  seg.content,
                  style: AppTheme.mono(context, fontSize: 12.5, color: t.textSecondary),
                ),
              ),
            ),
          );
        }

        if (seg.isCode) {
          return _CopyableCodeBlock(code: seg.content, language: seg.language);
        }

        if (seg.content.trim().isEmpty) return const SizedBox.shrink();
        return MarkdownBody(
          data: seg.content,
          selectable: true,
          styleSheet: styleSheet,
          onTapLink: (_, href, _) {
            if (href == null) return;
            final uri = Uri.tryParse(href);
            if (uri != null &&
                (uri.scheme == 'https' || uri.scheme == 'http') &&
                uri.host.isNotEmpty) {
              launchUrl(uri, mode: LaunchMode.externalApplication);
            }
          },
        );
      }).toList(),
    );
  }
}

class _CopyableCodeBlock extends StatelessWidget {
  const _CopyableCodeBlock({required this.code, this.language});

  final String code;
  final String? language;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Container(
      margin: const EdgeInsets.symmetric(vertical: 6),
      decoration: BoxDecoration(
        color: t.background,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: t.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 6, 4, 4),
            child: Row(
              children: [
                Text(
                  (language == null || language!.isEmpty) ? 'CODE' : language!.toUpperCase(),
                  style: AppTheme.mono(context, fontSize: 10.5, color: t.textMuted),
                ),
                const Spacer(),
                IconButton(
                  tooltip: 'Copy code',
                  visualDensity: VisualDensity.compact,
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: code));
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Code copied')),
                    );
                  },
                  icon: Icon(LucideIcons.copy, size: 14, color: t.textMuted),
                ),
              ],
            ),
          ),
          const Divider(),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.all(12),
            child: SelectableText(
              code,
              style: AppTheme.mono(context, fontSize: 12.5, color: t.textPrimary),
            ),
          ),
        ],
      ),
    );
  }
}

class _Segment {
  const _Segment(this.content, {this.isMath = false, this.isCode = false, this.language});

  final String content;
  final bool isMath;
  final bool isCode;
  final String? language;
}

List<_Segment> _splitDisplayMath(String input) {
  final result = <_Segment>[];
  // Extract fenced code blocks first so `$$` inside code stays literal.
  final codeRe = RegExp(r'```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```');
  var cursor = 0;

  void addProseWithMath(String text) {
    final mathRe = RegExp(r'\$\$([\s\S]*?)\$\$');
    var mCursor = 0;
    for (final m in mathRe.allMatches(text)) {
      if (m.start > mCursor) {
        result.add(_Segment(text.substring(mCursor, m.start)));
      }
      result.add(_Segment((m.group(1) ?? '').trim(), isMath: true));
      mCursor = m.end;
    }
    if (mCursor < text.length) {
      result.add(_Segment(text.substring(mCursor)));
    }
  }

  for (final match in codeRe.allMatches(input)) {
    if (match.start > cursor) {
      addProseWithMath(input.substring(cursor, match.start));
    }
    result.add(_Segment(
      (match.group(2) ?? '').trimRight(),
      isCode: true,
      language: match.group(1),
    ));
    cursor = match.end;
  }
  if (cursor < input.length) {
    addProseWithMath(input.substring(cursor));
  }
  return result;
}
