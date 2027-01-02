import 'package:material_ui/material_ui.dart';

import '../../../config/app_config.dart';
import '../../../theme/app_theme.dart';
import '../../../widgets/ai_data_notice.dart';
import '../../../widgets/primitives.dart';

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('About EduMind')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('EduMind AI', style: Theme.of(context).textTheme.headlineSmall),
                  const SizedBox(height: 4),
                  Text(
                    'v${AppConfig.appVersion} (build ${AppConfig.versionCode})',
                    style: AppTheme.mono(context, fontSize: 12.5),
                  ),
                  const SizedBox(height: 10),
                  Text(
                    'A native Flutter learning companion that rebuilds your study plan from how you actually perform. Score under 60% on a quiz and a revision task moves to the top of your planner automatically.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            const AiDataNotice(),
          ],
        ),
      ),
    );
  }
}
