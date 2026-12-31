import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import fr from '@/dictionaries/fr.json';

import B2bPage from '../page';

const open = async (locale = 'fr') =>
  render(await B2bPage({ params: Promise.resolve({ locale }) })).container;

const FALSE_CLAIMS =
  /musées? partenaires?|partner museums?|alimenté par les données de votre collection|powered by your collection/i;

describe('SITE-VRAI-2 · page pour les musées', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('SITE-VRAI-2 · l’existant au présent, l’avenir à part', async () => {
    await open();

    const today = within(
      screen.getByRole('region', { name: 'Ce que vos visiteurs peuvent faire aujourd’hui' }),
    );
    for (const capability of [/huit langues/i, /voix/i, /photo/i, /compar/i]) {
      expect(today.getAllByText(capability).length).toBeGreaterThan(0);
    }
    expect(today.queryByText(/votre collection/i)).not.toBeInTheDocument();

    const next = within(
      screen.getByRole('region', { name: 'Ce que nous voulons construire avec vous' }),
    );
    expect(next.getAllByText(/votre collection/i).length).toBeGreaterThan(0);
  });

  it.each(['fr', 'en'])('SITE-VRAI-2 · en %s, aucun partenaire inventé', async (locale) => {
    expect((await open(locale)).textContent).not.toMatch(FALSE_CLAIMS);
  });

  it('SITE-VRAI-2 · la demande de contact part et se confirme', async () => {
    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(null, { status: 204 })),
    );
    vi.stubGlobal('fetch', fetchMock);
    await open();
    const form = within(screen.getByRole('region', { name: 'Parlons-en' }));
    fireEvent.change(form.getByLabelText(/Email professionnel/), {
      target: { value: 'conservation@musee.example' },
    });
    fireEvent.change(form.getByLabelText(/Votre nom/), { target: { value: 'Camille' } });
    fireEvent.change(form.getByLabelText(/Nom du musée/), { target: { value: 'Musée test' } });
    fireEvent.click(form.getByLabelText(/Votre rôle/));
    fireEvent.click(form.getByRole('option', { name: fr.landing.b2b.contact.roleOptions.curator }));
    fireEvent.change(form.getByLabelText(/Message/), { target: { value: 'Bonjour, parlons-en.' } });
    fireEvent.click(form.getByRole('checkbox'));
    fireEvent.click(form.getByRole('button', { name: 'Envoyer' }));

    expect(await form.findByText(/Merci/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/leads/b2b');
  });
});
