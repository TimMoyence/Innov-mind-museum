import type { ReactElement } from 'react';
import { Modal } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { BiometricSetupSheet } from '@/features/auth/ui/BiometricSetupSheet';
import { SourceCitation } from '@/features/chat/ui/SourceCitation';
import type { CityPackState } from '@/features/museum/application/useOfflinePacks';
import { OfflinePackPrompt } from '@/features/museum/ui/OfflinePackPrompt';
import { QuotaUpsellModal } from '@/features/paywall/ui/QuotaUpsellModal';

import { makeCitationSource, makeQuotaReason } from './factories';

const onClose = jest.fn();
const onActivate = jest.fn();
const onDecline = jest.fn();

const DOWNLOADING: CityPackState = { status: 'active', percentage: 42, bytesOnDisk: 1024 };

const offlinePack = (packState: CityPackState): ReactElement => (
  <OfflinePackPrompt
    visible
    cityName="Bordeaux"
    packState={packState}
    errorVisible={false}
    onAccept={jest.fn()}
    onDecline={onDecline}
    onRetry={jest.fn()}
    onDismiss={onClose}
    testID="offline"
  />
);

export const SHEETS = {
  quota: <QuotaUpsellModal visible reason={makeQuotaReason()} onClose={onClose} />,
  biometric: (
    <BiometricSetupSheet
      visible
      biometricLabel="Face ID"
      onActivate={onActivate}
      onSkip={onClose}
    />
  ),
  offline: offlinePack({ status: 'absent' }),
  downloading: offlinePack(DOWNLOADING),
  sources: (
    <SourceCitation sources={[makeCitationSource({ title: 'Louvre', quote: 'Salle 711' })]} />
  ),
};

export type SheetName = keyof typeof SHEETS;

export const openSheet = (name: SheetName): void => {
  render(SHEETS[name]);
  if (name === 'sources') fireEvent.press(screen.getByTestId('source-citation-marker'));
};

export const touchOutside = (): void => {
  const backdrops = screen
    .UNSAFE_getByType(Modal)
    .findAll(({ type }) => typeof type !== 'string' && type.name === 'Pressable')
    .filter(({ props }) => !props.children);
  act(() => {
    for (const { props } of backdrops) (props.onPress as (() => void) | undefined)?.();
  });
};

export const goBackOnAndroid = (): void => {
  fireEvent(screen.UNSAFE_getByType(Modal), 'requestClose');
};

export const timesClosed = (): number => onClose.mock.calls.length;

export const isSourceListOpen = (): boolean =>
  screen.queryByTestId('source-citation-title') !== null;

export const otherAnswers = (): number =>
  onActivate.mock.calls.length + onDecline.mock.calls.length;
