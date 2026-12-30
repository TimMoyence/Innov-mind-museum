import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answersFor } from '@/content/answers';

import { installIntersections, renderVisite, useReducedMotion } from './visite.fixtures';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const failure = (status: number, code: string) => reply(status, { error: { code, message: code } });

const wanderer = () =>
  within(screen.getByRole('region', { name: 'Le Voyageur contemplant une mer de nuages' }));
const field = () => wanderer().getByRole<HTMLInputElement>('textbox', { name: 'Votre question' });

const ask = async (question: string) => {
  fireEvent.change(field(), { target: { value: question } });
  await act(async () => {
    fireEvent.click(wanderer().getByRole('button', { name: 'Envoyer' }));
    await Promise.resolve();
  });
};

const expectKeptAnswersAndApp = () => {
  const [first] = answersFor('wanderer-above-the-sea-of-fog', 'fr');
  expect(wanderer().getByRole('button', { name: first?.question })).toBeEnabled();
  expect(wanderer().getByRole('link', { name: /App Store/ })).toHaveAttribute(
    'href',
    'https://apps.apple.com/fr/app/musaium/id6761004268',
  );
  expect(wanderer().getByRole('link', { name: /Android/ })).toHaveAttribute(
    'href',
    '/fr#telecharger',
  );
};

describe('SITE-VISITE-3 · question libre', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    sessionStorage.clear();
    installIntersections();
    useReducedMotion(true);
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('SITE-VISITE-3 · annonce l’IA et la limite avant l’envoi, puis le nombre du serveur', async () => {
    fetchMock.mockResolvedValue(
      reply(200, {
        text: 'Des montagnes de grès.',
        sources: [{ title: 'Musée', url: 'https://example.org/' }],
        remaining: 1,
      }),
    );
    renderVisite();
    expect(wanderer().getByText(/envoyée à une IA/)).toBeInTheDocument();
    expect(wanderer().getByText(/3 questions par jour/)).toBeInTheDocument();

    await ask('Où est-il ?');

    expect(await wanderer().findByText('Des montagnes de grès.')).toBeInTheDocument();
    expect(wanderer().getByText('1 source')).toBeInTheDocument();
    expect(wanderer().getByText(/Il vous reste 1 question aujourd’hui/)).toBeInTheDocument();
    expect(field()).toHaveValue('');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('/api/site/questions');
    expect(JSON.parse(init?.body as string)).toEqual({
      artwork: 'wanderer-above-the-sea-of-fog',
      question: 'Où est-il ?',
      locale: 'fr',
      consent: true,
    });
  });

  it.each([
    ['DAILY_LIMIT_REACHED', 429, /Vous avez posé vos 3 questions/],
    ['SITE_QUESTIONS_CLOSED', 503, /Les questions en direct sont fermées pour le moment/],
  ])('SITE-VISITE-3 · %s ferme la barre et propose l’app', async (code, status, message) => {
    fetchMock.mockResolvedValue(failure(status, code));
    renderVisite();

    await ask('Et lui ?');

    expect(await wanderer().findByText(message)).toBeInTheDocument();
    expect(wanderer().queryByRole('textbox')).not.toBeInTheDocument();
    expectKeptAnswersAndApp();
  });

  it.each([
    ['503 LLM_UNAVAILABLE', () => Promise.resolve(failure(503, 'LLM_UNAVAILABLE'))],
    ['429 TOO_MANY_REQUESTS', () => Promise.resolve(failure(429, 'TOO_MANY_REQUESTS'))],
    ['serveur injoignable', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('SITE-VISITE-3 · %s : réessayez, barre ouverte, texte gardé', async (_name, answer) => {
    fetchMock.mockImplementation(answer);
    renderVisite();

    await ask('Et lui ?');

    expect(await wanderer().findByText(/[Rr]éessayez/)).toBeInTheDocument();
    expect(field()).toHaveValue('Et lui ?');
    expect(wanderer().queryByText(/vos 3 questions|fermées/)).not.toBeInTheDocument();
  });

  it('SITE-VISITE-11 · l’accueil qui revient après une question refusée se montre en haut', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(500);
    let refuse: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        refuse = resolve;
      }),
    );
    renderVisite();
    const thread = wanderer().getByRole('region', { name: /^Conversation/ });

    await ask('Et lui ?');
    expect(thread.scrollTop).toBe(500);
    refuse(failure(503, 'LLM_UNAVAILABLE'));

    expect(await wanderer().findByText('Que regardez-vous ?')).toBeInTheDocument();
    expect(thread.scrollTop).toBe(0);
  });

  it('SITE-VISITE-3 · un double clic n’envoie qu’une question', async () => {
    let release: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    renderVisite();
    fireEvent.change(field(), { target: { value: 'Une seule ?' } });
    const send = wanderer().getByRole('button', { name: 'Envoyer' });
    fireEvent.click(send);
    fireEvent.click(send);

    release(reply(200, { text: 'Oui.', sources: [], remaining: 2 }));

    await waitFor(() => {
      expect(wanderer().getByText('Oui.')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('SITE-VISITE-3 · une question vide ne part pas', async () => {
    renderVisite();
    await ask('   ');

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
