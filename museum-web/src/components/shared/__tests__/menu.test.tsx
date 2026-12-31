import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import Header from '@/components/shared/Header';
import fr from '@/dictionaries/fr.json';

vi.mock('next/navigation', () => ({
  usePathname: () => '/fr',
  useSearchParams: () => new URLSearchParams(),
}));

describe('menu du téléphone', () => {
  it('annonce son état, puis se referme quand on choisit une page', () => {
    render(<Header dict={fr.nav} locale="fr" />);
    const toggle = screen.getByRole('button', { name: 'Menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'menu');

    fireEvent.click(toggle);
    expect(screen.getByRole('button', { name: 'Fermer' })).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(screen.getByRole('link', { name: 'Œuvres' }));

    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('aria-expanded', 'false');
  });
});
