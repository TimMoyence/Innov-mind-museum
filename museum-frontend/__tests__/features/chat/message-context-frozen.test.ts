const mockRequest = jest.fn();
jest.mock('@/shared/api/httpRequest', () => ({
  httpRequest: (...args: unknown[]) => mockRequest(...args),
}));

import { postAudioMessage } from '@/features/chat/infrastructure/chatApi/audio';
import { postMessage } from '@/features/chat/infrastructure/chatApi/send';

import { makePostMessageResponse } from '../../helpers/factories';

const CONTEXT = {
  museumMode: true,
  location: 'lat:44.8,lng:-0.5',
  guideLevel: 'expert',
  locale: 'fr',
  preClassified: 'art',
  audioDescriptionMode: false,
  voiceMode: true,
  contentPreferences: ['history'],
} as const;

type Context = Partial<Omit<typeof CONTEXT, 'contentPreferences'>> & {
  contentPreferences?: ['history'];
};

const SENDERS: [string, (context: Context) => Promise<unknown>][] = [
  ['texte', (context) => postMessage({ sessionId: 's1', text: 'Bonjour', ...context })],
  ['photo', (context) => postMessage({ sessionId: 's1', imageUri: 'file:///a.jpg', ...context })],
  [
    'vocal',
    (context) => postAudioMessage({ sessionId: 's1', audioUri: 'file:///a.m4a', ...context }),
  ],
];

const contextSent = (): unknown => {
  const [, { body }] = mockRequest.mock.calls[0] as [string, { body: string | FormData }];
  if (typeof body === 'string') return (JSON.parse(body) as { context: unknown }).context;
  return JSON.parse(body.get('context') as string);
};

describe.each(SENDERS)('SOC-1 · %s', (_name, send) => {
  beforeEach(() => {
    mockRequest.mockReset().mockResolvedValue(makePostMessageResponse());
  });

  it('SOC-1 · les huit champs du contexte partent', async () => {
    await send({ ...CONTEXT, contentPreferences: ['history'] });
    expect(contextSent()).toEqual(CONTEXT);
  });

  it('SOC-1 · un champ non renseigné est absent, jamais null', async () => {
    await send({ locale: 'fr' });
    expect(contextSent()).toEqual({ locale: 'fr' });
    expect(Object.keys(contextSent() as object)).toEqual(['locale']);
  });
});
