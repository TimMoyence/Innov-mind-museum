import { useCallback, useEffect, useState } from 'react';

import { consentApi } from '@/features/chat/infrastructure/consentApi';
import { consentStorageService } from '@/features/chat/infrastructure/consentStorageService';
import {
  THIRD_PARTY_AI_SCOPES,
  type ThirdPartyAiScope,
} from '@/features/chat/domain/consentScopes';
import {
  onAccountChange,
  settleWrite,
  watchSession,
} from '@/features/settings/infrastructure/accountPreference';

export { clearConsentAcceptedFlag } from '@/features/chat/infrastructure/consentStorageService';

const recordChoice = async (chosen: readonly ThirdPartyAiScope[]): Promise<boolean> => {
  const isSameSession = watchSession();
  const active = new Set<string>();
  const readActive = async () => {
    for (const { scope, revokedAt } of await consentApi.list()) {
      if (revokedAt === null) active.add(scope);
    }
  };
  const refusals = [await settleWrite(readActive(), 'consent.list')];
  for (const scope of THIRD_PARTY_AI_SCOPES) {
    if (!isSameSession()) return false;
    if (chosen.includes(scope)) {
      refusals.push(await settleWrite(consentApi.grant(scope), 'consent.grant', { scope }));
    } else if (active.has(scope)) {
      refusals.push(await settleWrite(consentApi.revoke(scope), 'consent.revoke', { scope }));
    }
  }
  return isSameSession() && refusals.every((refusal) => refusal === null);
};

export const recordAgreement = async (
  grantedScopes?: readonly ThirdPartyAiScope[],
): Promise<void> => {
  if (grantedScopes?.length && !(await recordChoice(grantedScopes))) return;
  await consentStorageService.setAccepted();
};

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
    return onAccountChange((isSameVisitor) => {
      if (isSameVisitor) recheckConsent();
    });
  }, [recheckConsent]);

  const acceptAiConsent = useCallback(async (grantedScopes?: readonly ThirdPartyAiScope[]) => {
    await recordAgreement(grantedScopes);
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
