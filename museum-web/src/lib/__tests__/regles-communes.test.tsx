import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { contactErrors, EmailField } from '@/components/forms/PublicForm';
import { LegalPage } from '@/components/shared/PageTexte';
import { displayName } from '@/lib/display-name';
import { resolveLocale } from '@/lib/i18n';
import { formatShortDate } from '@/lib/i18n-format';

describe('règles communes du site', () => {
  it.each([
    [{ firstname: 'Ada', lastname: 'Lovelace' }, 'Ada Lovelace'],
    [{ firstname: 'Ada', lastname: null }, 'Ada'],
    [{ firstname: null }, 'ada@musaium.com'],
  ])('nomme un compte %j', (names, shown) => {
    expect(displayName({ email: 'ada@musaium.com', ...names })).toBe(shown);
  });

  it.each([
    ['en', 'en'],
    ['fr', 'fr'],
    ['xx', 'fr'],
    ['toString', 'fr'],
  ])('la langue « %s » du lien donne « %s »', (asked, served) => {
    expect(resolveLocale(asked)).toBe(served);
  });

  it('écrit une date courte dans la langue de la page', () => {
    expect(formatShortDate('2026-05-01T10:00:00Z', 'fr-FR')).toBe('1 mai 2026');
    expect(formatShortDate('2026-05-01T10:00:00Z', 'en-US')).toBe('May 1, 2026');
  });

  const dict = { errorValidation: 'requis', errorEmail: 'adresse illisible' };
  it.each([
    [
      { email: ' ', consent: false },
      { email: 'requis', consent: 'requis' },
    ],
    [{ email: 'ada', consent: true }, { email: 'adresse illisible' }],
    [{ email: ' ada@musaium.com ', consent: true }, {}],
  ])('contrôle l’adresse et l’accord %j', (contact, errors) => {
    expect(contactErrors(contact, dict)).toEqual(errors);
  });

  it('le champ d’adresse porte son erreur', () => {
    render(
      <EmailField id="mail" label="E-mail" error="requis" value="" onChange={() => undefined} />,
    );
    expect(screen.getByLabelText('E-mail')).toHaveAccessibleDescription('requis');
  });

  it('une page légale dit sa version et sa date', () => {
    render(
      <LegalPage
        locale="fr"
        title="Conditions"
        version="v2"
        lastUpdated="2026-05-01"
        sections={[{ id: 'objet', title: 'Objet', paragraphs: ['Texte'] }]}
      />,
    );
    expect(screen.getByText('v2 — 1 mai 2026')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Objet');
  });
});
