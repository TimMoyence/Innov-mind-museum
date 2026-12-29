import { useCallback, useEffect, useState } from 'react';
import * as Sentry from '@sentry/react-native';

import { consentApi } from '@/features/chat/infrastructure/consentApi';
import { consentStorageService } from '@/features/chat/infrastructure/consentStorageService';
import type { ThirdPartyAiScope } from '@/features/chat/domain/consentScopes';

export { clearConsentAcceptedFlag } from '@/features/chat/infrastructure/consentStorageService';

export const useAiConsent = () => {
  const [showAiConsent, setIsConsentShown] = useState(false);
  const [consentResolved, setConsentResolved] = useState(false);

  const setShowAiConsent = useCallback((isShown: boolean) => {
    setIsConsentShown(isShown);
    if (!isShown) setConsentResolved(false);
  }, []);

  const recheckConsent = useCallback(() => {
    consentStorageService
      .readAccepted()
      .then((v) => {
        if (v !== 'true') setIsConsentShown(true);
      })
      .catch(() => {
        setIsConsentShown(true);
      })
      .finally(() => {
        setConsentResolved(true);
      });
  }, []);

  useEffect(() => {
    recheckConsent();
  }, [recheckConsent]);

  const acceptAiConsent = useCallback(async (grantedScopes?: readonly ThirdPartyAiScope[]) => {
    if (grantedScopes && grantedScopes.length > 0) {
      for (const scope of grantedScopes) {
        try {
          await consentApi.grant(scope);
        } catch (grantError) {
          Sentry.captureException(grantError, {
            tags: { flow: 'consent.grant', scope },
          });
        }
      }
    }
    await consentStorageService.setAccepted();
    setIsConsentShown(false);
  }, []);

  return {
    showAiConsent,
    setShowAiConsent,
    consentResolved,
    acceptAiConsent,
    recheckConsent,
  };
};
