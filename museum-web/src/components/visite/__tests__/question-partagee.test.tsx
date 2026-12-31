import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { installIntersections, look, renderVisite, useReducedMotion } from './visite.fixtures';

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
const failure = (status: number, code: string) => reply(status, { error: { code, message: code } });

const at = (name: string) => within(screen.getByRole('region', { name }));
const wanderer = () => at('Le Voyageur contemplant une mer de nuages');
const arnolfini = () => at('Les Époux Arnolfini');
const field = () => wanderer().getByRole<HTMLInputElement>('textbox', { name: 'Votre question' });

const ask = async (question: string) => {
  fireEvent.change(field(), { target: { value: question } });
  await act(async () => {
    fireEvent.click(wanderer().getByRole('button', { name: 'Envoyer' }));
    await Promise.resolve();
  });
};

describe('SITE-VISITE-3 · une seule limite pour toute la visite', () => {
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

  it('SITE-VISITE-3 · le nombre restant vaut à tous les arrêts', async () => {
    fetchMock.mockResolvedValue(reply(200, { text: 'Oui.', sources: [], remaining: 0 }));
    renderVisite();

    await ask('Et lui ?');

    expect(await arnolfini().findByText(/Il vous reste 0 question/)).toBeInTheDocument();
    expect(arnolfini().queryByText(/3 questions par jour/)).not.toBeInTheDocument();
    expect(arnolfini().getByRole('link', { name: /App Store/ })).toBeInTheDocument();
  });

  it('SITE-VISITE-3 · une limite atteinte ferme toutes les barres, annoncée une seule fois', async () => {
    fetchMock.mockResolvedValue(failure(429, 'DAILY_LIMIT_REACHED'));
    renderVisite();

    await ask('Et lui ?');

    expect(await arnolfini().findByText(/Vous avez posé vos 3 questions/)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(
      screen
        .getAllByRole('status')
        .filter(({ textContent }) => textContent.includes('vos 3 questions')),
    ).toHaveLength(1);
  });

  it('SITE-VISITE-3 · une réponse tardive ne rouvre pas une barre fermée', async () => {
    let answer: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise((resolve) => {
        answer = resolve;
      }),
    );
    fetchMock.mockResolvedValueOnce(failure(503, 'SITE_QUESTIONS_CLOSED'));
    renderVisite();
    await ask('Et lui ?');
    fireEvent.change(arnolfini().getByRole('textbox'), { target: { value: 'Et eux ?' } });
    fireEvent.click(arnolfini().getByRole('button', { name: 'Envoyer' }));
    expect(await arnolfini().findByText(/fermées pour le moment/)).toBeInTheDocument();

    answer(reply(200, { text: 'Un inconnu.', sources: [], remaining: 2 }));

    expect(await wanderer().findByText('Un inconnu.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('SITE-VISITE-11 · toucher le champ referme la feuille ouverte par la démonstration', async () => {
    useReducedMotion(false);
    renderVisite();
    const watch = at('La Ronde de nuit');
    act(() => {
      look('night-watch', true);
    });
    expect(await watch.findByRole('dialog', {}, { timeout: 2_000 })).toBeInTheDocument();

    fireEvent.focus(watch.getByRole('textbox'));

    expect(watch.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('SITE-VISITE-3 · pendant l’envoi le champ attend, rien de tapé ne peut se perdre', async () => {
    let refuse: (cause: Error) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise((_, reject) => {
        refuse = reject;
      }),
    );
    renderVisite();
    await ask('Et lui ?');
    expect(field()).toHaveAttribute('readonly');

    refuse(new TypeError('Failed to fetch'));

    expect(await wanderer().findByText(/[Rr]éessayez/)).toBeInTheDocument();
    expect(field()).not.toHaveAttribute('readonly');
    expect(field()).toHaveValue('Et lui ?');
  });

  it('SITE-VISITE-3 · reposer une question en vain garde sa première réponse', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { text: 'Un inconnu.', sources: [], remaining: 2 }));
    renderVisite();
    await ask('Et lui ?');
    expect(await wanderer().findByText('Un inconnu.')).toBeInTheDocument();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

    await ask('Et lui ?');

    expect(await wanderer().findByText(/[Rr]éessayez/)).toBeInTheDocument();
    expect(wanderer().getByText('Un inconnu.')).toBeInTheDocument();
  });

  it('SITE-VISITE-3 · reposer une question avec succès remplace sa réponse', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { text: 'Un inconnu.', sources: [], remaining: 2 }));
    fetchMock.mockResolvedValueOnce(reply(200, { text: 'Un rêveur.', sources: [], remaining: 1 }));
    renderVisite();
    await ask('Et lui ?');
    await ask('Et lui ?');

    expect(await wanderer().findByText('Un rêveur.')).toBeInTheDocument();
    expect(wanderer().queryByText('Un inconnu.')).not.toBeInTheDocument();
  });
});
