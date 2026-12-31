import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useLinkToken } from './useLinkToken';

vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

const open = (address: string, page: string): string | null => {
  window.history.replaceState(null, '', address);
  const { result, unmount } = renderHook(() => useLinkToken(page));
  const token = result.current;
  unmount();
  return token;
};

describe('useLinkToken', () => {
  it('garde le jeton quand la page change de langue, sans le prêter à une autre page', () => {
    expect(open('/en/reset-password?token=X', 'reset-password')).toBe('X');
    expect(window.location.search).toBe('');
    expect(open('/fr/reset-password', 'reset-password')).toBe('X');
    expect(open('/fr/verify-email', 'verify-email')).toBeNull();
    expect(open('/fr/reset-password?token=Y', 'reset-password')).toBe('Y');
  });
});
