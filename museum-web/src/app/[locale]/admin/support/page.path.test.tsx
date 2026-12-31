import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';

import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { AdminDictProvider } from '@/lib/admin-dictionary';

import AdminSupportPage from './page';

const TICKET = '7b1f6a52-3c0d-4e8f-9a61-2d5c8e7f9b10';

const query = vi.hoisted(() => ({ current: '' }));
const apiGet = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/admin/support',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query.current),
}));

vi.mock('@/components/admin/ExportCsvButton', () => ({ ExportCsvButton: () => null }));

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  apiGet,
}));

const open = (search: string): void => {
  query.current = search;
  render(
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <AdminSupportPage />
    </AdminDictProvider>,
  );
};

describe('ADMIN-CHEMIN-1 · le ticket lu dans l’adresse', () => {
  beforeEach(() => {
    apiGet.mockReset();
    apiGet.mockReturnValue(new Promise(() => undefined));
  });

  it('un UUID appelle son ticket', async () => {
    open(`ticket=${TICKET}`);
    await waitFor(() => {
      expect(apiGet).toHaveBeenCalledTimes(1);
    });
    expect(apiGet.mock.calls[0]?.[0]).toBe(`/api/support/tickets/${TICKET}`);
  });

  it.each([
    'ticket=../../auth/me/export',
    'ticket=..',
    'ticket=',
    `ticket=${TICKET}/../../../auth/me/export`,
    `ticket=${TICKET}?x=1`,
  ])('%s montre le choix d’un ticket, sans appel', (search) => {
    open(search);
    expect(screen.getByText(mockAdminDict.supportPage.selectTicket)).toBeInTheDocument();
    expect(apiGet).not.toHaveBeenCalled();
  });
});
