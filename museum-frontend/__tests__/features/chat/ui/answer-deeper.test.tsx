import '../../../helpers/test-utils';
import { linesOnScreen, openAnswerScreen, settle } from '../../../helpers/answer-screen.setup';
import { fireEvent, screen } from '../../../helpers/render-chat-screen';

import {
  makeAssistantMessage,
  makeChatUiMessage,
  makeCitationSource,
} from '../../../helpers/factories';

const DEEPER = 'Claude Deschamps dirigea le chantier.';
const LINK = 'En savoir plus';

const answer = (deeperContext?: string) =>
  makeAssistantMessage(
    { id: 'answer-1', text: 'Le pont date de 1822.', createdAt: '2026-12-29T10:00:00.000Z' },
    {
      detectedArtwork: undefined,
      recommendations: ['Pourquoi 17 arches ?'],
      sources: [makeCitationSource()],
      deeperContext,
    },
  );

const nextTurn = [
  makeChatUiMessage({
    id: 'question-2',
    text: 'Et après ?',
    createdAt: '2026-12-29T10:01:00.000Z',
  }),
  makeAssistantMessage(
    { id: 'answer-2', text: 'Il fut élargi.', createdAt: '2026-12-29T10:02:00.000Z' },
    { detectedArtwork: undefined, recommendations: [], deeperContext: 'En 1954.' },
  ),
];

const unfold = async () => {
  fireEvent.press(screen.getByRole('button', { name: LINK }));
  await settle();
};

describe('CHAT-SUITE-2 · le complément prolonge la réponse', () => {
  it('CHAT-SUITE-2 · déplié juste sous le texte, avant les sources et les suites', async () => {
    await openAnswerScreen({ messages: [answer(DEEPER)] });
    expect(screen.queryByText(DEEPER)).toBeNull();
    expect(screen.getByRole('button', { name: LINK }).props.accessibilityHint).toBeUndefined();

    await unfold();

    expect(screen.queryByRole('button', { name: LINK })).toBeNull();
    const lines = linesOnScreen();
    const order = ['Le pont date de 1822.', DEEPER, '1 source', 'Pourquoi 17 arches ?'].map(
      (line) => lines.indexOf(line),
    );
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('CHAT-SUITE-2 · reste déplié après un nouveau message, qui porte son propre lien', async () => {
    const { update } = await openAnswerScreen({ messages: [answer(DEEPER)] });
    await unfold();

    await update({ messages: [answer(DEEPER), ...nextTurn] });

    expect(screen.getByText(DEEPER)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: LINK })).toHaveLength(1);
  });

  it('CHAT-SUITE-2 · une ancienne réponse garde son lien', async () => {
    await openAnswerScreen({ messages: [answer(DEEPER), ...nextTurn] });

    expect(screen.getAllByRole('button', { name: LINK })).toHaveLength(2);
    expect(screen.queryByText(DEEPER)).toBeNull();
  });

  it('CHAT-SUITE-2 · sans complément, aucun lien', async () => {
    await openAnswerScreen({ messages: [answer()] });

    expect(screen.queryByText(LINK)).toBeNull();
  });

  it('CHAT-SUITE-2 · reste déplié quand la conversation se recharge après une comparaison', async () => {
    const { update } = await openAnswerScreen({ messages: [answer(DEEPER)] });
    await unfold();

    await update({ messages: [answer(DEEPER)], isLoading: true });
    await update({ messages: [answer(DEEPER), ...nextTurn] });

    expect(screen.getByText(DEEPER)).toBeTruthy();
  });
});
