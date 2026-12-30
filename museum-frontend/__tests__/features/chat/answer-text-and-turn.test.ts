import {
  keepUnsent,
  toSpokenText,
  type ChatUiMessage,
} from '@/features/chat/application/chatSessionLogic.pure';
import { makeAssistantMessage, makeChatUiMessage } from '@/__tests__/helpers/factories';

describe('keepUnsent', () => {
  const at = (minute: number) => `2026-12-29T10:0${String(minute)}:00.000Z`;
  const question = makeChatUiMessage({ id: 'q', text: 'Pourquoi ?', createdAt: at(1) });
  const answer = makeAssistantMessage({ id: 'a', createdAt: at(2) });
  const failed = { ...question, id: 'local', sendFailed: true };
  const failedPhoto = {
    ...failed,
    text: 'Image envoyée',
    hasFallbackText: true,
    image: { url: 'file:///photo.jpg', expiresAt: '' },
  };
  const nextDay = '2026-12-30T10:00:00.000Z';
  const idsOf = (loaded: ChatUiMessage[], current: ChatUiMessage[]) =>
    keepUnsent(loaded, current, (id) => id === 'queued').map(({ id }) => id);

  it.each([
    ['a sent message is replaced by the loaded ones', [question, answer], [question], ['q', 'a']],
    ['a queued question is kept', [answer], [{ ...question, id: 'queued' }], ['a', 'queued']],
    ['a failed question never received is kept', [answer], [failed], ['a', 'local']],
    ['a failed question hides its unanswered copy', [question], [failed], ['local']],
    [
      'an answered copy never removes the failure',
      [question, answer],
      [failed],
      ['q', 'a', 'local'],
    ],
    [
      'a photo sent late by the queue never removes the next failed photo',
      [
        { ...question, text: '', imageRef: 's3://1.jpg', createdAt: at(5) },
        { ...answer, createdAt: at(6) },
      ],
      [
        { ...failedPhoto, id: 'sent-by-queue', sendFailed: undefined, createdAt: at(0) },
        { ...failedPhoto, createdAt: at(7) },
      ],
      ['q', 'a', 'local'],
    ],
    [
      'an unanswered question already on screen stays next to the failure',
      [question],
      [question, { ...failed, createdAt: at(3) }],
      ['q', 'local'],
    ],
    [
      'a failed photo without text hides its unanswered copy',
      [{ ...question, text: '', imageRef: 's3://photo.jpg' }],
      [failedPhoto],
      ['local'],
    ],
    [
      'an old answered question does not hide a new failure',
      [question, answer],
      [{ ...failed, createdAt: nextDay }],
      ['q', 'a', 'local'],
    ],
    [
      'an old answered photo does not hide a new failed photo',
      [{ ...question, text: '', imageRef: 's3://photo.jpg' }, answer],
      [{ ...failedPhoto, createdAt: nextDay }],
      ['q', 'a', 'local'],
    ],
    [
      'a photo with a text is not the copy of a photo without',
      [{ ...question, text: '', imageRef: 's3://photo.jpg' }, answer],
      [{ ...failedPhoto, text: 'Qui est-ce ?', hasFallbackText: undefined }],
      ['q', 'a', 'local'],
    ],
    [
      'a retry that succeeded does not hide the next failure',
      [question, { ...question, id: 'q2', createdAt: at(2) }, { ...answer, createdAt: at(3) }],
      [
        { ...question, id: 'retried', createdAt: at(2) },
        { ...failed, createdAt: at(4) },
      ],
      ['q', 'q2', 'a', 'local'],
    ],
    [
      'two failures stay below the answer when the second repeats an old question',
      [question, answer],
      [question, answer, { ...failed, id: 'other', text: 'Qui ?' }, failed],
      ['q', 'a', 'other', 'local'],
    ],
    [
      'a failure stays above the question asked next, even when that one is asked again',
      [
        question,
        answer,
        { ...question, id: 'q2', createdAt: at(3) },
        { ...answer, id: 'a2', createdAt: at(4) },
      ],
      [{ ...failed, text: 'Qui ?' }, question, answer, { ...question, id: 'sent' }],
      ['local', 'q', 'a', 'q2', 'a2'],
    ],
  ])('%s', (_case, loaded, current, expected) => {
    expect(idsOf(loaded, current)).toEqual(expected);
  });
});

describe('toSpokenText', () => {
  it.each([
    ['Le **Pont de pierre** date de _1822_.', 'Le Pont de pierre date de 1822.'],
    ['## Histoire\n- Dix-sept arches\n> Citation', 'Histoire\nDix-sept arches\nCitation'],
    ['Voir [la page](https://musaium.com).', 'Voir la page.'],
    ['17 - 2 = 15', '17 - 2 = 15'],
    ['', ''],
  ])('%j', (markdown, spoken) => {
    expect(toSpokenText(markdown)).toBe(spoken);
  });
});
