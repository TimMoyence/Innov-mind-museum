import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/features/auth/application/AuthContext';
import { PRIVACY_POLICY_CONTENT } from '@/features/legal/privacyPolicyContent';
import { LegalSections } from '@/features/legal/ui/LegalSections';
import { LiquidButton } from '@/shared/ui/LiquidButton';
import { LiquidScreen } from '@/shared/ui/LiquidScreen';

const { version, lastUpdated, controllerName, controllerAddress, contactEmail, dpoContact } =
  PRIVACY_POLICY_CONTENT;

const IDENTITY = [
  `Version: ${version}`,
  `Last updated: ${lastUpdated}`,
  `Controller: ${controllerName}`,
  `Address: ${controllerAddress}`,
  `Privacy contact: ${contactEmail}`,
  `DPO contact: ${dpoContact}`,
];

export default function PrivacyScreen() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();

  return (
    <LiquidScreen title={PRIVACY_POLICY_CONTENT.title} scroll>
      <LegalSections
        sections={[
          { id: 'identity', title: t('privacy.subtitle'), paragraphs: IDENTITY },
          {
            id: 'quick-facts',
            title: t('privacy.quick_facts'),
            paragraphs: PRIVACY_POLICY_CONTENT.quickFacts.map(
              ({ label, value }) => `${label}: ${value}`,
            ),
          },
          {
            id: 'rights-summary',
            title: t('privacy.gdpr_rights'),
            paragraphs: PRIVACY_POLICY_CONTENT.rightsSummary.map((right) => `• ${right}`),
          },
          ...PRIVACY_POLICY_CONTENT.sections,
          {
            id: 'request',
            title: t('privacy.request_title'),
            paragraphs: [t('privacy.request_text')],
          },
        ]}
      />
      {isAuthenticated ? (
        <>
          <LiquidButton
            label={t('privacy.open_support')}
            accessibilityLabel={t('a11y.privacy.open_support')}
            onPress={() => {
              router.push('/(stack)/support');
            }}
          />
          <LiquidButton
            variant="secondary"
            label={t('preferences.title')}
            accessibilityLabel={t('a11y.settings.preferences')}
            onPress={() => {
              router.push('/(stack)/preferences');
            }}
          />
        </>
      ) : null}
    </LiquidScreen>
  );
}
