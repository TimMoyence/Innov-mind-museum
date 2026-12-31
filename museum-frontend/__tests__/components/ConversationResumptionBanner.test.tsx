import '../helpers/test-utils';
import { fireEvent, render, screen } from '@testing-library/react-native';

import type { ResumableSession } from '@/features/chat/application/useResumableSession';
import {
  ConversationResumptionBanner,
  visitAge,
} from '@/features/chat/ui/ConversationResumptionBanner';

import { speakAppLanguage } from '../helpers/real-i18n';

const HOUR = 3_600_000;

const show = (visit: Partial<ResumableSession> = {}) => {
  speakAppLanguage('fr');
  const actions = { onResume: jest.fn(), onDismiss: jest.fn() };
  render(
    <ConversationResumptionBanner
      session={{
        id: 'sess-test',
        museumName: 'Louvre',
        lastArtworkTitle: 'La Liseuse',
        updatedAt: new Date(Date.now() - 2 * HOUR).toISOString(),
        ...visit,
      }}
      {...actions}
    />,
  );
  return actions;
};

describe('ConversationResumptionBanner', () => {
  it('names the artwork, the museum and the age of the visit', () => {
    show();

    expect(screen.getByText('Reprendre La Liseuse')).toBeTruthy();
    expect(screen.getByText('Louvre — il y a 2 h')).toBeTruthy();
    expect(
      screen.getByLabelText('Reprendre la conversation sur La Liseuse au Louvre'),
    ).toBeTruthy();
  });

  it.each([null, ''])('does without the artwork and the museum (%p)', (nothing) => {
    show({ lastArtworkTitle: nothing, museumName: nothing });

    expect(screen.getByText('Reprendre votre dernière conversation')).toBeTruthy();
    expect(screen.getByText('il y a 2 h')).toBeTruthy();
  });

  it('resumes the visit or dismisses the card, never both', () => {
    const { onResume, onDismiss } = show();
    fireEvent.press(screen.getByTestId('conversation-resumption-banner'));
    expect(onResume.mock.calls).toEqual([['sess-test']]);
    expect(onDismiss).not.toHaveBeenCalled();

    fireEvent.press(screen.getByTestId('conversation-resumption-dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(onResume).toHaveBeenCalledTimes(1);
  });
});

describe('visitAge', () => {
  const now = 1_700_000_000_000;

  it.each([
    [0, 'minutes', 1],
    [59_999, 'minutes', 1],
    [5 * 60_000, 'minutes', 5],
    [HOUR - 1, 'minutes', 59],
    [HOUR, 'hours', 1],
    [24 * HOUR - 1, 'hours', 23],
    [24 * HOUR, 'days', 1],
    [-HOUR, 'minutes', 1],
  ])('reads %d ms as %s: %d', (age, unit, count) => {
    expect(visitAge(new Date(now - age).toISOString(), now)).toEqual({ unit, count });
  });

  it('reads an unknown date as one minute', () => {
    expect(visitAge('not-an-iso', now)).toEqual({ unit: 'minutes', count: 1 });
  });
});
