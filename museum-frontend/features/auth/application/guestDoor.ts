import { create } from 'zustand';

import type { ThirdPartyAiScope } from '@/features/chat/domain/consentScopes';

type Enter = (scopes: readonly ThirdPartyAiScope[]) => void;

interface GuestDoor {
  reason: 'consent' | 'limit' | 'full' | null;
  enter: Enter | null;
  isRegistering: boolean;
}

const CLOSED: GuestDoor = { reason: null, enter: null, isRegistering: false };

export const useGuestDoor = create<GuestDoor>()(() => CLOSED);

export const openGuestDoor = (reason: 'limit' | 'full'): void => {
  useGuestDoor.setState({ ...CLOSED, reason });
};

export const askToEnter = (enter: Enter): void => {
  useGuestDoor.setState({ ...CLOSED, reason: 'consent', enter });
};

export const closeGuestDoor = ({ isRegistering = false } = {}): void => {
  useGuestDoor.setState({ ...CLOSED, isRegistering });
};
