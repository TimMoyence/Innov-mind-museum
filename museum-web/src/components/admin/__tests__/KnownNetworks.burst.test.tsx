import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { KnownNetworks } from '@/components/admin/KnownNetworks';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import type * as ApiModule from '@/lib/api';

const BURST = { network: '8.8.8.1/32', guests: 3 };

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('@/lib/api', async (load) => ({
  ...(await load<typeof ApiModule>()),
  apiGet: api.get,
  apiPost: api.post,
}));

it('ADM-10 · une rafale d’invités se classe depuis son bandeau, qui disparaît', async () => {
  let bursts = [BURST];
  api.get.mockImplementation(() => Promise.resolve({ networks: [], bursts }));
  api.post.mockImplementation(() => {
    bursts = [];
    return Promise.resolve({});
  });
  render(
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <KnownNetworks />
    </AdminDictProvider>,
  );

  const classify = await screen.findByRole('button', { name: 'Classify' });
  const alert = screen.getByRole('status');
  expect(alert).toHaveTextContent('3 guests from 8.8.8.1/32 in 24 hours');
  expect(alert).toContainElement(classify);
  fireEvent.click(classify);

  expect(screen.getByLabelText('Address or range')).toHaveValue(BURST.network);
  const name = screen.getByLabelText('Name');
  expect(name).toHaveFocus();
  fireEvent.change(name, { target: { value: 'Museum' } });
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'visitor' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

  await waitFor(() => {
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  expect(api.post).toHaveBeenCalledWith('/api/admin/networks', {
    network: BURST.network,
    name: 'Museum',
    audience: 'visitor',
  });
});
