import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AdminSupportPage from '@/app/[locale]/admin/support/page';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import type * as ApiModule from '@/lib/api';

import { mockAdminDict } from '../helpers/admin-dict.fixture';

const A = '7b1f6a52-3c0d-4e8f-9a61-2d5c8e7f9b10';
const B = '1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

const { ticketInUrl, mockApiGet, mockApiPost } = vi.hoisted(() => ({
  ticketInUrl: vi.fn<() => string>(),
  mockApiGet: vi.fn(),
  mockApiPost: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useSearchParams: () => ({ get: ticketInUrl }) }));
vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  apiGet: mockApiGet,
  apiPost: mockApiPost,
}));

const page = () => (
  <AdminDictProvider dict={mockAdminDict} locale="en">
    <AdminSupportPage />
  </AdminDictProvider>
);

const ticketAt = (url: string) => ({
  id: url.includes(A) ? A : B,
  subject: url.includes(A) ? 'Sujet A' : 'Sujet B',
  userId: 42,
  status: 'open',
  priority: 'high',
  createdAt: '2025-06-01T08:00:00Z',
  messages: [],
});

const type = (value: string) => {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } });
};

const openFirst = async () => {
  ticketInUrl.mockReturnValue(A);
  const { rerender } = render(page());
  await screen.findByText('Sujet A');
  type('Pour A');
  return (ticket: string) => {
    ticketInUrl.mockReturnValue(ticket);
    rerender(page());
  };
};

describe('le support, d’un ticket à l’autre', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockImplementation((url: string) => Promise.resolve({ ticket: ticketAt(url) }));
  });

  it('SUPPORT-PAR-TICKET · une réponse commencée reste à son ticket', async () => {
    const go = await openFirst();

    go(B);
    expect(screen.queryByText('Sujet A')).toBeNull();
    await screen.findByText('Sujet B');
    expect(screen.getByRole('textbox')).toHaveValue('');

    go(A);
    await screen.findByText('Sujet A');
    expect(screen.getByRole('textbox')).toHaveValue('Pour A');
  });

  it('SUPPORT-ENVOI-EN-VOL · un envoi terminé après un changement de ticket laisse le nouveau à l’écran', async () => {
    const { promise, resolve } = Promise.withResolvers();
    mockApiPost.mockReturnValue(promise);
    const go = await openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    go(B);
    await screen.findByText('Sujet B');
    type('Pour B');
    resolve({});
    await new Promise((done) => setTimeout(done, 20));

    expect(screen.getByText('Sujet B')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Pour B');

    go(A);
    await screen.findByText('Sujet A');
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('SUPPORT-ENVOI-SEUL · une réponse en cours d’envoi ne part pas deux fois après un détour', async () => {
    const { promise, resolve } = Promise.withResolvers();
    mockApiPost.mockReturnValue(promise);
    const go = await openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    go(B);
    await screen.findByText('Sujet B');
    go(A);
    await screen.findByText('Sujet A');
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();

    const reads = mockApiGet.mock.calls.length;
    resolve({});
    expect(await screen.findByRole('button', { name: 'Send' })).toBeDisabled();
    expect(mockApiPost).toHaveBeenCalledTimes(1);
    expect(mockApiGet.mock.calls.length).toBe(reads + 1);
  });
});
