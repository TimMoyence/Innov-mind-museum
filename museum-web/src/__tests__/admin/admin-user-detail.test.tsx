import { Suspense, useEffect, useMemo } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { AuthProvider, useAuth } from '@/lib/auth';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import UserDetailPage from '@/app/[locale]/admin/users/[id]/page';
import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { makeAdminPerson, servePerson } from '@/__tests__/helpers/admin-user.fixture';
import { requireIndex } from '@/__tests__/helpers/require-index';
import type { AdminPersonDTO } from '@/lib/admin-types';
import type * as ApiModule from '@/lib/api';

const mockPush = vi.fn();
const mockReplace = vi.fn();
vi.mock('next/navigation', () => ({
  usePathname: () => '/en/admin/users/42',
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}));

vi.mock('next/link', () => ({
  default: ({
    children,
    href,
    ...props
  }: {
    children: React.ReactNode;
    href: string;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

const { mockApiGet, mockApiPost, mockApiPatch, mockApiDelete } = vi.hoisted(() => ({
  mockApiGet: vi.fn(),
  mockApiPost: vi.fn(),
  mockApiPatch: vi.fn(),
  mockApiDelete: vi.fn(),
}));

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  apiGet: mockApiGet,
  apiPost: mockApiPost,
  apiPatch: mockApiPatch,
  apiDelete: mockApiDelete,
  registerLogoutHandler: vi.fn(),
}));

const { ApiError } = await import('@/lib/api');

const makeUser = (overrides: Partial<AdminPersonDTO> = {}): AdminPersonDTO =>
  makeAdminPerson({
    id: 42,
    email: 'bob@test.com',
    firstname: 'Bob',
    lastname: 'Smith',
    ...overrides,
  });

const saved = (person: AdminPersonDTO) => () => {
  mockApiGet.mockImplementation(servePerson(person));
  return Promise.resolve({ user: person });
};

interface LoginUser {
  id: number;
  email: string;
  firstname: string | null;
  lastname: string | null;
  role: 'visitor' | 'moderator' | 'museum_manager' | 'admin' | 'super_admin';
  onboardingCompleted: boolean;
}

function mockLoginAs(login: LoginUser) {
  mockApiPost.mockResolvedValueOnce({
    accessToken: 'at',
    refreshToken: 'rt',
    expiresIn: 900,
    refreshExpiresIn: 86400,
    user: login,
  });
}

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <AuthProvider>
        <Suspense fallback={<div>Loading…</div>}>{children}</Suspense>
      </AuthProvider>
    </AdminDictProvider>
  );
}

function AuthenticatedDetailPage({
  loginAs,
  targetId = '42',
}: {
  loginAs: LoginUser;
  targetId?: string;
}) {
  const { login, isAuthenticated } = useAuth();
  useEffect(() => {
    if (!isAuthenticated) {
      void login(loginAs.email, 'pass');
    }
  }, [isAuthenticated, login, loginAs.email]);
  const params = useMemo(() => Promise.resolve({ locale: 'en', id: targetId }), [targetId]);
  if (!isAuthenticated) return <div>Logging in…</div>;
  return <UserDetailPage params={params} />;
}

const ADMIN_LOGIN: LoginUser = {
  id: 1,
  email: 'admin@test.com',
  firstname: 'Admin',
  lastname: 'User',
  role: 'admin',
  onboardingCompleted: true,
};

const SUPER_ADMIN_LOGIN: LoginUser = {
  id: 99,
  email: 'tim@musaium.fr',
  firstname: 'Tim',
  lastname: 'Owner',
  role: 'super_admin',
  onboardingCompleted: true,
};

const MOD_LOGIN: LoginUser = {
  id: 7,
  email: 'mod@test.com',
  firstname: 'Mod',
  lastname: 'User',
  role: 'moderator',
  onboardingCompleted: true,
};

describe('UserDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    document.cookie = 'admin-authz=; Path=/; Max-Age=0; SameSite=Lax';
  });

  it('renders user identity fields when fetch succeeds', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    expect(screen.getByText('bob@test.com')).toBeInTheDocument();
    expect(screen.getByText('visitor')).toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
  });

  it('shows error state on 404', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockRejectedValueOnce(new ApiError(404, 'Not Found', 'User not found', 'NOT_FOUND'));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('User not found.')).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('ADM-8 · une fiche illisible se recharge sur place', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockRejectedValueOnce(new Error('network'));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    const retry = await screen.findByRole('button', { name: 'Try again' });
    mockApiGet.mockImplementation(servePerson(makeUser()));
    fireEvent.click(retry);

    expect(await screen.findByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
  });

  it('renders the Change role button for admin and exposes the action panel', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Change role' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('renders Suspend + Delete buttons for super_admin', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Suspend' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
  });

  it('hides mutation buttons for moderator (read-only)', async () => {
    mockLoginAs(MOD_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={MOD_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Change role' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Suspend' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete' })).not.toBeInTheDocument();
  });

  it('issues PATCH /role on change-role confirm', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));
    mockApiPatch.mockImplementationOnce(saved(makeUser({ role: 'moderator' })));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Change role' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Confirm' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('New role'), { target: { value: 'moderator' } });
    expect(screen.getByRole('button', { name: 'Confirm' })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(mockApiPatch).toHaveBeenCalledWith('/api/admin/users/42/role', {
        role: 'moderator',
      });
    });
    await waitFor(() => {
      expect(screen.getByText('moderator')).toBeInTheDocument();
    });
  });

  it('ACTIONS-UTILISATEUR · issues POST /unsuspend on confirm and announces the reactivation', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser({ suspended: true })));
    mockApiPost.mockImplementationOnce(saved(makeUser({ suspended: false })));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Unsuspend' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unsuspend' }));

    await waitFor(() => {
      expect(mockApiPost).toHaveBeenLastCalledWith('/api/admin/users/42/unsuspend', undefined);
    });
    expect(await screen.findByText('User reactivated.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('issues POST /suspend on confirm', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));
    mockApiPost.mockImplementationOnce(saved(makeUser({ suspended: true })));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    const confirmBtns = screen
      .getAllByRole('button', { name: 'Suspend' })
      .filter((btn) => btn.classList.contains('bg-red-600'));
    expect(confirmBtns.length).toBeGreaterThan(0);
    fireEvent.click(requireIndex(confirmBtns, 0, 'suspend confirm buttons'));

    await waitFor(() => {
      expect(mockApiPost).toHaveBeenLastCalledWith('/api/admin/users/42/suspend', undefined);
    });
    await waitFor(() => {
      const badges = screen.getAllByText('Suspended');
      expect(badges.length).toBeGreaterThan(0);
    });
  });

  it('ACTIONS-UTILISATEUR · un refus remplace le succès de l’action précédente', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));
    mockApiPost.mockImplementationOnce(saved(makeUser({ suspended: true })));
    mockApiPost.mockRejectedValueOnce(new Error('network'));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    for (const [action, outcome] of [
      ['Suspend', 'User suspended.'],
      ['Unsuspend', 'This action failed. Please try again.'],
    ] as const) {
      fireEvent.click(await screen.findByRole('button', { name: action }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: action }));
      expect(await screen.findByText(outcome)).toBeInTheDocument();
    }

    expect(screen.queryByText('User suspended.')).not.toBeInTheDocument();
  });

  it('disables Delete confirm until the email is typed exactly', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser()));

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    const input = screen.getByLabelText('Type email to confirm');
    const deleteButtonsInModal = screen
      .getAllByRole('button', { name: 'Delete' })
      .filter((b) => b.classList.contains('bg-red-600'));
    const firstDeleteBtn = requireIndex(deleteButtonsInModal, 0, 'delete modal buttons');
    expect(firstDeleteBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'wrong@test.com' } });
    expect(firstDeleteBtn).toBeDisabled();

    fireEvent.change(input, { target: { value: 'bob@test.com' } });
    expect(firstDeleteBtn).not.toBeDisabled();

    mockApiDelete.mockResolvedValueOnce({});
    fireEvent.click(firstDeleteBtn);

    await waitFor(() => {
      expect(mockApiDelete).toHaveBeenCalledWith('/api/admin/users/42');
    });
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/en/admin/users');
    });
  });

  it('surfaces the last-admin error verbatim through the dict mapping', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser({ role: 'admin' })));
    mockApiDelete.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', 'CANNOT_DELETE_LAST_ADMIN', 'CANNOT_DELETE_LAST_ADMIN'),
    );

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Type email to confirm'), {
      target: { value: 'bob@test.com' },
    });
    const deleteButtonsInModal = screen
      .getAllByRole('button', { name: 'Delete' })
      .filter((b) => b.classList.contains('bg-red-600'));
    fireEvent.click(requireIndex(deleteButtonsInModal, 0, 'last-admin delete confirm'));

    await waitFor(() => {
      expect(screen.getByText('Cannot delete the last admin.')).toBeInTheDocument();
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Account' })).toHaveTextContent(
      'Cannot delete the last admin.',
    );
  });

  it('DERNIER-ADMIN · rétrograder le dernier administrateur affiche « The last admin cannot lose the admin role. »', async () => {
    mockLoginAs(ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser({ role: 'admin' })));
    mockApiPatch.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', 'Cannot remove the last admin', 'CANNOT_DEMOTE_LAST_ADMIN'),
    );

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change role' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('New role'), { target: { value: 'visitor' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(screen.getByText('The last admin cannot lose the admin role.')).toBeInTheDocument();
    });
  });

  it('SUPER-ADMIN-SEUL · un super_admin rétrogradé depuis sa connexion qui touche au rôle d’un super_admin lit « Only a super admin can grant or remove the super admin role. »', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser({ role: 'super_admin' })));
    mockApiPatch.mockRejectedValueOnce(
      new ApiError(403, 'Forbidden', 'SUPER_ADMIN_REQUIRED', 'SUPER_ADMIN_REQUIRED'),
    );

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Change role' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('New role'), { target: { value: 'admin' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));

    await waitFor(() => {
      expect(
        screen.getByText('Only a super admin can grant or remove the super admin role.'),
      ).toBeInTheDocument();
    });
  });

  it('SUPER-ADMIN-SEUL · suspendre le dernier administrateur actif affiche « The last admin cannot be suspended. »', async () => {
    mockLoginAs(SUPER_ADMIN_LOGIN);
    mockApiGet.mockImplementation(servePerson(makeUser({ role: 'admin' })));
    mockApiPost.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', 'CANNOT_SUSPEND_LAST_ADMIN', 'CANNOT_SUSPEND_LAST_ADMIN'),
    );

    render(
      <Providers>
        <AuthenticatedDetailPage loginAs={SUPER_ADMIN_LOGIN} />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Bob Smith' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Suspend' }));
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });
    const confirm = screen
      .getAllByRole('button', { name: 'Suspend' })
      .filter((btn) => btn.classList.contains('bg-red-600'));
    fireEvent.click(requireIndex(confirm, 0, 'suspend confirm buttons'));

    await waitFor(() => {
      expect(screen.getByText('The last admin cannot be suspended.')).toBeInTheDocument();
    });
  });
});
