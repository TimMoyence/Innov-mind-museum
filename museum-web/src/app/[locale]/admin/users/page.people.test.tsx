import { Suspense, useMemo, useState, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { makeAdminPerson, resolvedParams } from '@/__tests__/helpers/admin-user.fixture';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import type { AdminPersonDTO, AdminVisitDTO, UserRole } from '@/lib/admin-types';
import type * as ApiModule from '@/lib/api';

import UserDetailPage from './[id]/page';
import UsersLayout from './layout';
import UsersPage from './page';

const { api, navigation, viewer } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() },
  navigation: { selected: null as string | null, go: (_href: string): void => undefined },
  viewer: { id: 99, role: 'super_admin' as string },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: (href: string) => {
      navigation.go(href);
    },
  }),
  useSelectedLayoutSegment: () => navigation.selected,
}));

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: ReactNode; href: string }) => (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        event.preventDefault();
        navigation.go(href);
      }}
    >
      {children}
    </a>
  ),
}));

vi.mock('@/lib/auth', () => ({ useAuth: () => ({ user: viewer }) }));

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  apiGet: api.get,
  apiPost: api.post,
  apiPatch: api.patch,
  apiDelete: api.remove,
}));

const { ApiError } = await import('@/lib/api');

const claire = makeAdminPerson({
  id: 12,
  firstname: 'Claire',
  lastname: 'Dubois',
  email: 'claire@test.com',
  questions: 2,
  audience: { audience: 'visitor', reason: { kind: 'no_sign', network: null } },
});
const guest = makeAdminPerson({
  id: 130,
  firstname: null,
  lastname: null,
  email: null,
  guest: true,
  questions: 1,
  audience: { audience: 'store_tester', reason: { kind: 'network', network: 'Apple' } },
});

const visit = (overrides: Partial<AdminVisitDTO> = {}): AdminVisitDTO => ({
  id: 'visit-1',
  museumName: 'Louvre',
  title: 'The gesture of the hand',
  lastQuestionAt: '2026-12-05T10:00:00Z',
  questions: 2,
  asked: [
    { id: 'q1', askedAt: '2026-12-05T09:00:00Z', text: null, withPhoto: true },
    { id: 'q2', askedAt: '2026-12-05T10:00:00Z', text: 'Why this gesture?', withPhoto: false },
  ],
  ...overrides,
});

const HOME = {
  id: 5,
  network: '2a01:e0a:0:20e0::/64',
  name: 'Home',
  audience: 'team',
  source: 'entered',
  updatedAt: '2026-12-31T10:00:00Z',
};

let people: AdminPersonDTO[];
let visits: () => Promise<unknown>;

const pageOf = (data: unknown[]) => ({
  data,
  page: 1,
  limit: 20,
  total: data.length,
  totalPages: 1,
});

const serve = (url: string): Promise<unknown> => {
  if (url === '/api/admin/networks') return Promise.resolve({ networks: [HOME], bursts: [] });
  if (url.includes('/visits?')) return visits();
  const sheet = /\/users\/(\d+)$/.exec(url);
  if (!sheet) return Promise.resolve(pageOf(people));
  const user = people.find(({ id }) => id === Number(sheet[1]));
  return user
    ? Promise.resolve({ user })
    : Promise.reject(new ApiError(404, 'Not Found', 'User not found', 'NOT_FOUND'));
};

function Screen({ start }: { start: string | null }) {
  const [selected, setSelected] = useState(start);
  navigation.selected = selected;
  navigation.go = (href) => {
    setSelected(/\/users\/(.+)$/.exec(href)?.[1] ?? null);
  };
  const params = useMemo(() => resolvedParams(selected ?? ''), [selected]);
  return (
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <UsersLayout>
        <Suspense fallback={null}>
          {selected === null ? <UsersPage /> : <UserDetailPage params={params} />}
        </Suspense>
      </UsersLayout>
    </AdminDictProvider>
  );
}

const open = (role: UserRole, start: string | null = null) => {
  viewer.role = role;
  render(<Screen start={start} />);
};

const list = () => screen.getByRole('navigation', { name: 'Users' });
const sheetOf = (name: string) => screen.findByRole('heading', { level: 1, name });
const requested = (part: string) =>
  api.get.mock.calls.map(([url]) => String(url)).filter((url) => url.includes(part));

describe('ADM-8 · la fiche montre la catégorie et sa raison', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    people = [claire, guest];
    visits = () => Promise.resolve(pageOf([visit()]));
    api.get.mockImplementation(serve);
  });

  it('ADM-8 · un clic sur une personne ouvre sa fiche, la liste reste à gauche', async () => {
    open('super_admin');
    fireEvent.click(await within(list()).findByRole('link', { name: /Claire Dubois/ }));

    expect(await sheetOf('Claire Dubois')).toBeInTheDocument();
    expect(screen.getByText('No sign of a test')).toBeInTheDocument();
    expect(await screen.findByText('Why this gesture?')).toBeInTheDocument();
    expect(screen.getByText('Photo')).toBeInTheDocument();
    expect(within(list()).getByRole('link', { name: /Guest 130/ })).toBeInTheDocument();
    expect(requested('/api/admin/users?')).toHaveLength(1);
  });

  it('ADM-8 · la fiche propose un retour vers la liste', async () => {
    open('admin', '12');
    await sheetOf('Claire Dubois');

    fireEvent.click(screen.getByRole('link', { name: /Back to users/ }));

    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Claire Dubois' })).not.toBeInTheDocument();
    });
  });

  it('ADM-8 · un invité effacé est introuvable, la liste reste', async () => {
    open('super_admin', '4821');

    expect(await screen.findByText('User not found.')).toBeInTheDocument();
    expect(await within(list()).findByRole('link', { name: /Claire Dubois/ })).toBeInTheDocument();
    expect(requested('/visits')).toEqual([]);
  });

  it('ADM-8 · la fiche d’un invité n’a ni rôle, ni suspension, ni suppression', async () => {
    open('super_admin', '130');
    await sheetOf('Guest 130');

    expect(screen.getByText('Network: Apple')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change category' })).toBeInTheDocument();
    for (const name of ['Change role', 'Suspend', 'Delete', 'Promote to premium']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it.each(['admin', 'moderator'] as const)(
    'ADM-8 · %s voit les visites sans texte, sans changer la catégorie ni voir les réseaux',
    async (role) => {
      visits = () => Promise.resolve(pageOf([visit({ title: null, asked: null })]));
      open(role, '12');
      await sheetOf('Claire Dubois');

      expect(await screen.findByRole('heading', { name: /Louvre/ })).toBeInTheDocument();
      expect(screen.getByText('2 questions')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Change category' })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('link', { name: /Back to users/ }));
      await waitFor(() => {
        expect(screen.queryByRole('heading', { name: 'Claire Dubois' })).not.toBeInTheDocument();
      });
      expect(screen.queryByRole('heading', { name: 'Known networks' })).not.toBeInTheDocument();
      expect(requested('/networks')).toEqual([]);
    },
  );

  it('ADM-8 · changer la catégorie met à jour la fiche et la liste', async () => {
    open('super_admin', '130');
    await sheetOf('Guest 130');
    api.patch.mockImplementation(() => {
      people = [
        claire,
        { ...guest, audience: { audience: 'team', reason: { kind: 'manual', network: null } } },
      ];
      return Promise.resolve({});
    });

    fireEvent.click(screen.getByRole('button', { name: 'Change category' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog)
        .getAllByRole('option')
        .map(({ textContent }) => textContent),
    ).toEqual(['Automatic', 'Visitor', 'Team', 'Store tester', 'Automated test']);
    expect(within(dialog).getByRole('button', { name: 'Confirm' })).toBeDisabled();
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'team' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    expect(await screen.findByText('Chosen by hand')).toBeInTheDocument();
    expect(api.patch).toHaveBeenCalledWith('/api/admin/users/130/audience', { choice: 'team' });
    expect(await within(list()).findByText('Team')).toBeInTheDocument();
    expect(requested('/visits')).toHaveLength(1);
  });

  it('ADM-8 · une lecture non enregistrée le dit, sans texte', async () => {
    visits = () =>
      Promise.reject(new ApiError(503, 'Unavailable', 'refused', 'READING_NOT_RECORDED'));
    open('super_admin', '12');

    expect(
      await screen.findByText('This reading could not be recorded. Please try again.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Why this gesture?')).not.toBeInTheDocument();

    visits = () => Promise.resolve(pageOf([visit()]));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Why this gesture?')).toBeInTheDocument();
  });

  it('ADM-8 · une liste illisible se recharge sur place', async () => {
    api.get.mockRejectedValueOnce(new Error('network'));
    open('admin');

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await within(list()).findByRole('link', { name: /Claire Dubois/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('ADM-8 · la liste se filtre par catégorie et par rôle', async () => {
    open('admin');
    await within(list()).findByRole('link', { name: /Claire Dubois/ });

    fireEvent.change(screen.getByRole('combobox', { name: 'Category' }), {
      target: { value: 'to_confirm' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Role' }), {
      target: { value: 'visitor' },
    });

    await waitFor(() => {
      expect(requested('audience=to_confirm&role=visitor')).toHaveLength(1);
    });
  });

  it('ADM-8 · la dernière personne d’une page change de catégorie, la liste revient à la page pleine', async () => {
    let moved = false;
    api.get.mockImplementation((url: string) => {
      if (!url.includes('/api/admin/users?')) return serve(url);
      const second = url.includes('page=2');
      const rows = second ? [guest] : [claire];
      return Promise.resolve({
        data: second && moved ? [] : rows,
        total: moved ? 10 : 11,
        totalPages: moved ? 1 : 2,
      });
    });
    api.patch.mockImplementation(() => {
      moved = true;
      return Promise.resolve({});
    });
    open('super_admin');
    await within(list()).findByRole('link', { name: /Claire Dubois/ });
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    fireEvent.click(await within(list()).findByRole('link', { name: /Guest 130/ }));
    await sheetOf('Guest 130');

    fireEvent.click(screen.getByRole('button', { name: 'Change category' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox'), { target: { value: 'team' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm' }));

    expect(await within(list()).findByRole('link', { name: /Claire Dubois/ })).toBeInTheDocument();
  });

  it('ADM-8 · un filtre changé pendant l’enregistrement d’un réseau reste appliqué', async () => {
    let saved: (value: unknown) => void = () => undefined;
    api.post.mockReturnValue(
      new Promise((done) => {
        saved = done;
      }),
    );
    open('super_admin');
    const networks = await screen.findByRole('region', { name: 'Known networks' });
    fireEvent.click(await within(networks).findByRole('button', { name: 'Edit Home' }));
    fireEvent.click(within(networks).getByRole('button', { name: 'Save' }));
    fireEvent.change(screen.getAllByRole('combobox', { name: 'Category' })[0] as HTMLElement, {
      target: { value: 'visitor' },
    });
    await waitFor(() => {
      expect(requested('audience=visitor')).toHaveLength(1);
    });

    saved({});

    await waitFor(() => {
      expect(requested('/api/admin/users?')).toHaveLength(3);
    });
    expect(requested('/api/admin/users?').at(-1)).toContain('audience=visitor');
  });

  it('ADM-8 · le super admin ajoute un réseau connu et lit le refus', async () => {
    open('super_admin');
    const networks = await screen.findByRole('region', { name: 'Known networks' });
    expect(await within(networks).findByText(HOME.network)).toBeInTheDocument();
    api.post.mockRejectedValueOnce(new ApiError(400, 'Bad Request', 'refused', 'NETWORK_TOO_WIDE'));

    fireEvent.change(within(networks).getByLabelText('Address or range'), {
      target: { value: '0.0.0.0/0' },
    });
    fireEvent.change(within(networks).getByLabelText('Name'), { target: { value: 'All' } });
    fireEvent.change(within(networks).getByLabelText('Category'), { target: { value: 'team' } });
    fireEvent.click(within(networks).getByRole('button', { name: 'Save' }));

    expect(await within(networks).findByText('This range is too wide.')).toBeInTheDocument();
    expect(api.post).toHaveBeenCalledWith('/api/admin/networks', {
      network: '0.0.0.0/0',
      name: 'All',
      audience: 'team',
    });
  });

  it('ADM-8 · le super admin corrige puis supprime un réseau, la liste suit', async () => {
    api.post.mockResolvedValue({});
    api.remove.mockResolvedValue(undefined);
    open('super_admin');
    const networks = await screen.findByRole('region', { name: 'Known networks' });

    fireEvent.click(await within(networks).findByRole('button', { name: 'Edit Home' }));
    expect(within(networks).getByLabelText('Address or range')).toHaveValue(HOME.network);
    fireEvent.change(within(networks).getByLabelText('Name'), { target: { value: 'Office' } });
    fireEvent.click(within(networks).getByRole('button', { name: 'Save' }));
    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith('/api/admin/networks', {
        network: HOME.network,
        name: 'Office',
        audience: 'team',
      });
    });
    await waitFor(() => {
      expect(requested('/api/admin/users?')).toHaveLength(2);
    });

    fireEvent.click(within(networks).getByRole('button', { name: 'Delete Home' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Delete' }),
    );
    await waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith('/api/admin/networks/5');
    });
    await waitFor(() => {
      expect(requested('/api/admin/users?')).toHaveLength(3);
    });
  });
});
