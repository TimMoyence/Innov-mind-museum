import '@/__tests__/helpers/test-utils';
import { Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { THIRD_PARTY_AI_SCOPES } from '@/features/chat/domain/consentScopes';
import { SettingsAiConsentCard } from '@/features/settings/ui/SettingsAiConsentCard';

const mockList = jest.fn();
jest.mock('@/features/chat/infrastructure/consentApi', () => ({
  consentApi: { list: () => mockList(), grant: jest.fn(), revoke: jest.fn() },
}));

const lineCount = () => screen.UNSAFE_getAllByType(Text).length;

describe('REGLAGES-STABLES-1', () => {
  it('REGLAGES-STABLES-1 · les accords tiennent leur place avant et après la réponse du serveur', async () => {
    let answer: (rows: unknown[]) => void = () => undefined;
    mockList.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    render(<SettingsAiConsentCard />);

    const waiting = screen.queryAllByRole('switch');
    expect(waiting).toHaveLength(THIRD_PARTY_AI_SCOPES.length);
    for (const row of waiting) expect(row).toBeDisabled();
    const linesBefore = lineCount();

    await act(async () => {
      answer(
        ['third_party_ai_text_openai', 'location_to_llm'].map((scope, id) => ({
          id,
          scope,
          version: '2026-06-01',
          grantedAt: '2026-12-31T10:00:00.000Z',
          revokedAt: null,
          source: 'api',
        })),
      );
      await Promise.resolve();
    });

    for (const row of screen.getAllByRole('switch')) expect(row).toBeEnabled();
    expect(lineCount()).toBe(linesBefore);
  });
});

describe('ACCORDS-ILLISIBLES-1', () => {
  it('ACCORDS-ILLISIBLES-1 · une liste illisible se dit et se redemande, sans montrer de faux refus modifiable', async () => {
    mockList.mockRejectedValueOnce(new Error('Network down')).mockResolvedValue([]);
    render(<SettingsAiConsentCard />);
    await act(async () => {
      await Promise.resolve();
    });

    for (const row of screen.getAllByRole('switch')) expect(row).toBeDisabled();
    expect(screen.queryAllByTestId('ai-consent-error')).toHaveLength(1);

    await act(async () => {
      fireEvent.press(screen.getByTestId('ai-consent-error-retry'));
      await Promise.resolve();
    });

    for (const row of screen.getAllByRole('switch')) expect(row).toBeEnabled();
    expect(screen.queryByTestId('ai-consent-error')).toBeNull();
  });
});
