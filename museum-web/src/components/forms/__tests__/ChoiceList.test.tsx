import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { ChoiceList } from '@/components/forms/ChoiceList';

const OPTIONS = { director: 'Direction', curator: 'Conservation', other: 'Autre' };

function Form() {
  const [value, setValue] = useState<keyof typeof OPTIONS | ''>('');
  return (
    <>
      <label htmlFor="role">Votre rôle</label>
      <ChoiceList
        id="role"
        options={OPTIONS}
        placeholder="Choisir"
        value={value}
        onChange={setValue}
      />
      <output>{value}</output>
    </>
  );
}

const list = () => screen.getByRole('combobox', { name: 'Votre rôle' });
const press = (...keys: string[]) => {
  for (const key of keys) fireEvent.keyDown(list(), { key });
};
const activeOption = () =>
  document.getElementById(list().getAttribute('aria-activedescendant') ?? '')?.textContent;

describe('SITE-FORMULAIRE-1 · une liste de choix sans contrôle du système', () => {
  it('SITE-FORMULAIRE-1 · s’ouvre au clic, choisit au clic et se referme', () => {
    render(<Form />);

    expect(document.querySelector('select')).toBeNull();
    expect(screen.queryByRole('option')).toBeNull();
    fireEvent.click(list());
    fireEvent.click(screen.getByRole('option', { name: 'Conservation' }));

    expect(screen.getByRole('status')).toHaveTextContent('curator');
    expect(list()).toHaveTextContent('Conservation');
    expect(list()).toHaveAttribute('aria-expanded', 'false');
  });

  it('SITE-FORMULAIRE-1 · prend le focus au clic, puis se ferme dès qu’on clique ailleurs', () => {
    render(<Form />);
    fireEvent.click(list());

    expect(list()).toHaveFocus();
    fireEvent.blur(list());

    expect(list()).toHaveAttribute('aria-expanded', 'false');
  });

  it('SITE-FORMULAIRE-1 · se parcourt entièrement au clavier', () => {
    render(<Form />);

    press('ArrowDown');
    expect(activeOption()).toBe('Direction');
    press('ArrowDown', 'ArrowDown', 'ArrowDown');
    expect(activeOption()).toBe('Autre');
    press('Home');
    expect(activeOption()).toBe('Direction');
    press('c');
    expect(activeOption()).toBe('Conservation');
    press('Enter');

    expect(screen.getByRole('status')).toHaveTextContent('curator');
  });

  it('SITE-FORMULAIRE-1 · Échap et la perte du focus referment sans choisir', () => {
    render(<Form />);

    press('Enter', 'ArrowDown', 'Escape');
    expect(list()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(list());
    fireEvent.blur(list());

    expect(list()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });
});
