import 'package:flutter/material.dart';
import 'package:srp_lanske/app/config/app_config.dart';
import 'package:srp_lanske/l10n/l10n.dart';
import 'package:srp_lanske/shared/utils/external_link.dart';

class AppFooter extends StatelessWidget {
  const AppFooter({super.key});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);

    return Material(
      color: Theme.of(context).scaffoldBackgroundColor,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 6, 12, 8),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Wrap(
              alignment: WrapAlignment.center,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                TextButton(
                  onPressed: () =>
                      openExternalUrl('${Uri.base.origin}/privacy/'),
                  child: Text(l10n.privacyPolicyLink),
                ),
                const Text('·'),
                TextButton(
                  onPressed: () => openExternalUrl('${Uri.base.origin}/terms/'),
                  child: Text(l10n.termsOfServiceLink),
                ),
              ],
            ),
            Text(
              '${l10n.appTitle} · ${l10n.appFooterText(AppConfig.releaseVersion)}',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
            ),
          ],
        ),
      ),
    );
  }
}
