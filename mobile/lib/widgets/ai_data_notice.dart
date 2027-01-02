import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import 'primitives.dart';

/// Honest disclosure explaining how prompts, voice, and uploads are sent to
/// external AI providers. Matches `client/src/components/AiDataNotice.jsx`.
class AiDataNotice extends StatelessWidget {
  const AiDataNotice({super.key, this.compact = false});

  final bool compact;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    if (compact) {
      return SurfaceCard(
        color: t.background,
        borderColor: t.border,
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(LucideIcons.shieldAlert, size: 15, color: t.warning),
            const SizedBox(width: 9),
            Expanded(
              child: Text(
                'Prompts, voice audio (never stored), and uploaded notes are processed by external AI providers (Groq/Gemini). Avoid sharing sensitive IDs or confidential documents.',
                style: Theme.of(context).textTheme.bodySmall?.copyWith(height: 1.45),
              ),
            ),
          ],
        ),
      );
    }

    return SurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.shieldAlert, size: 17, color: t.warning),
              const SizedBox(width: 8),
              Text('AI & Data Notice', style: Theme.of(context).textTheme.titleMedium),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            'EduMind AI sends your prompts, chat messages, voice recordings (transcribed via Groq Whisper and never stored on our servers), and uploaded PDFs/images to external AI providers such as Groq and Google Gemini.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 8),
          Text(
            'Free-tier provider APIs may retain or process submitted content under their own terms. Do not enter passwords, government IDs, financial info, or confidential documents.',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 8),
          Text(
            'Export all your data as JSON or delete your account anytime from Me → Settings.',
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ),
    );
  }
}
