import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import Reponse from '@/components/visite/Reponse';
import { type Answer, keepAnswers } from '@/content/answers';
import { comparisonFor, keepComparison } from '@/content/comparison';

const makeAnswer = (overrides: Partial<Answer> = {}): Answer => ({
  question: 'Qui sont-ils ?',
  text: 'Une compagnie de la garde civique.\n\nElle se met en marche.',
  sources: [],
  recordedAt: '2026-12-30T10:00:00.000Z',
  degraded: false,
  ...overrides,
});

const sources = [
  { title: 'Rijksmuseum', url: 'https://www.rijksmuseum.nl/ronde' },
  { title: 'Wikipédia', url: 'https://fr.wikipedia.org/wiki/La_Ronde_de_nuit' },
];

const match = { artworkId: 'las-meninas' };

describe('SITE-REP-1 · réponse gardée', () => {
  it('SITE-REP-1 · affiche le texte brut, la date et un lien par source', () => {
    render(<Reponse answer={makeAnswer({ sources })} locale="fr" />);

    expect(screen.getByText('Une compagnie de la garde civique.')).toBeInTheDocument();
    expect(screen.getByText('Elle se met en marche.')).toBeInTheDocument();
    expect(screen.getByText('2 sources')).toBeInTheDocument();
    expect(
      screen.getAllByRole('link', { hidden: true }).map((link) => link.getAttribute('href')),
    ).toEqual(sources.map(({ url }) => url));
    expect(screen.getByText(/30 décembre 2026/)).toBeInTheDocument();
  });

  it('SITE-REP-1 · sans source, seule la date accompagne le texte', () => {
    render(<Reponse answer={makeAnswer()} locale="en" />);

    expect(screen.getByText(/December 30, 2026/)).toBeInTheDocument();
    expect(screen.queryByText(/source/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('SITE-REP-1 · une source se dit au singulier', () => {
    render(<Reponse answer={makeAnswer({ sources: sources.slice(0, 1) })} locale="fr" />);

    expect(screen.getByText('1 source')).toBeInTheDocument();
  });

  it('SITE-REP-1 · un titre en italique ou en gras s’affiche sans astérisque', () => {
    const text = 'Voir *Lady with an Ermine*, puis **Manet**, soit 2 * 3 * 4.';
    const { container } = render(<Reponse answer={makeAnswer({ text })} locale="fr" />);

    expect(container.querySelector('em')).toHaveTextContent('Lady with an Ermine');
    expect(container.querySelector('strong')).toHaveTextContent('Manet');
    expect(container).toHaveTextContent('Voir Lady with an Ermine, puis Manet, soit 2 * 3 * 4.');
  });

  it('SITE-REP-1 · La Ronde de nuit n’est jamais sa propre voisine', () => {
    const matches = comparisonFor('fr').map(({ artworkId }) => artworkId);

    expect(matches[0]).toBe('liberty-leading-the-people');
    expect(matches).not.toContain('night-watch');
  });

  it('SITE-REP-1 · une réponse de repli, ou sans indicateur, n’est jamais gardée', () => {
    const real = makeAnswer();

    expect(
      keepAnswers([makeAnswer({ degraded: true }), makeAnswer({ degraded: undefined }), real]),
    ).toEqual([real]);
  });

  it('SITE-REP-1 · une comparaison de repli ou vide n’est jamais gardée', () => {
    expect(keepComparison({ matches: [match], fallbackReason: 'no_visual_neighbor' })).toEqual([]);
    expect(keepComparison({ matches: [] })).toEqual([]);
    expect(keepComparison({ matches: [match] })).toEqual([match]);
  });
});
