import { isValidElement, type ReactElement, type ReactNode } from 'react';

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import EmailTokenFlow from '@/components/auth/EmailTokenFlow';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import fr from '@/dictionaries/fr.json';

const apiPost = vi.hoisted(() => vi.fn());

vi.mock('next/font/google', () => ({ Inter: () => ({ variable: 'inter' }) }));
vi.mock('next/headers', () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock('next-plausible', () => ({ default: () => null }));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiPost,
}));

const findExclude = (node: ReactNode): string | undefined => {
  if (Array.isArray(node)) return node.map(findExclude).find((found) => found !== undefined);
  if (!isValidElement(node)) return undefined;
  const { exclude, children } = (node as ReactElement<{ exclude?: string; children?: ReactNode }>)
    .props;
  return exclude ?? findExclude(children);
};

const isExcluded = (exclude: string | undefined, path: string): boolean =>
  (exclude ?? '')
    .split(',')
    .filter(Boolean)
    .some((page) =>
      new RegExp(
        `^${page
          .trim()
          .replace(/\*\*/g, '.*')
          .replace(/([^.])\*/g, '$1[^\\s/]*')}/?$`,
      ).test(path),
    );

describe('FUITE-LIEN-1 · un lien d’e-mail et la mesure d’audience', () => {
  beforeEach(() => {
    apiPost.mockReset();
    apiPost.mockResolvedValue({});
  });

  it('les trois pages à jeton ne sont pas mesurées, l’accueil oui', async () => {
    const { default: RootLayout } = await import('./layout');
    const exclude = findExclude(await RootLayout({ children: null }));
    for (const locale of ['fr', 'en']) {
      for (const page of ['reset-password', 'verify-email', 'confirm-email-change']) {
        expect([page, isExcluded(exclude, `/${locale}/${page}`)]).toEqual([page, true]);
      }
      expect(isExcluded(exclude, `/${locale}`)).toBe(false);
      expect(isExcluded(exclude, `/${locale}/support`)).toBe(false);
    }
  });

  it('nouveau mot de passe : l’adresse perd le jeton, le formulaire l’envoie toujours', async () => {
    window.history.replaceState(null, '', '/fr/reset-password?token=X%2BY');
    const { rerender } = render(<ResetPasswordForm dict={fr.resetPassword} locale="fr" />);
    await waitFor(() => {
      expect(window.location.href).toMatch(/\/fr\/reset-password$/);
    });
    rerender(<ResetPasswordForm dict={fr.resetPassword} locale="fr" />);

    for (const label of [fr.resetPassword.newPassword, fr.resetPassword.confirmPassword]) {
      fireEvent.change(screen.getByLabelText(label), { target: { value: 'Password123!' } });
    }
    fireEvent.click(screen.getByRole('button', { name: fr.resetPassword.submit }));

    await waitFor(() => {
      expect(apiPost).toHaveBeenCalledWith('/api/auth/reset-password', {
        token: 'X+Y',
        newPassword: 'Password123!',
      });
    });
  });

  it('confirmation d’e-mail : un seul appel avec le jeton, adresse sans jeton', async () => {
    window.history.replaceState(null, '', '/fr/verify-email?token=X');
    const flow = (
      <EmailTokenFlow endpoint="/api/auth/verify-email" locale="fr" dict={fr.verifyEmail} />
    );
    const { rerender } = render(flow);
    await screen.findByText(fr.verifyEmail.success);
    rerender(flow);

    expect(window.location.href).toMatch(/\/fr\/verify-email$/);
    expect(apiPost.mock.calls).toEqual([['/api/auth/verify-email', { token: 'X' }]]);
    expect(screen.queryByText(fr.verifyEmail.invalidToken)).toBeNull();
  });
});
