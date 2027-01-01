import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '@/lib/auth';
import { AdminDictProvider } from '@/lib/admin-dictionary';
import UsersLayout from '@/app/[locale]/admin/users/layout';
import { mockAdminDict } from '@/__tests__/helpers/admin-dict.fixture';
import { makeAdminPerson as makeUser } from '@/__tests__/helpers/admin-user.fixture';
import type { PaginatedResponse, AdminPersonDTO } from '@/lib/admin-types';
import type * as ApiModule from '@/lib/api';

vi.mock('next/navigation', () => ({
  usePathname: () => '/en/admin/users',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSelectedLayoutSegment: () => null,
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

const mockApiGet = vi.fn();
const mockApiPatch = vi.fn();
const mockApiPost = vi.fn();

vi.mock('@/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  apiGet: (...args: unknown[]) => mockApiGet(...args) as Promise<unknown>,
  apiPatch: (...args: unknown[]) => mockApiPatch(...args) as Promise<unknown>,
  apiPost: (...args: unknown[]) => mockApiPost(...args) as Promise<unknown>,
  registerLogoutHandler: vi.fn(),
}));

const mockUsersPage1: PaginatedResponse<AdminPersonDTO> = {
  data: [
    makeUser({
      id: 1,
      firstname: 'Alice',
      lastname: 'Martin',
      email: 'alice@test.com',
      role: 'visitor',
    }),
    makeUser({ id: 2, firstname: 'Bob', lastname: 'Dupont', email: 'bob@test.com', role: 'admin' }),
    makeUser({
      id: 3,
      firstname: 'Charlie',
      lastname: 'Renard',
      email: 'charlie@test.com',
      role: 'moderator',
    }),
  ],
  page: 1,
  limit: 10,
  total: 25,
  totalPages: 3,
};

function AuthenticatedUsersPage() {
  const { login, isAuthenticated } = useAuth();

  if (!isAuthenticated) {
    void login('admin@test.com', 'pass');
  }

  return isAuthenticated ? <UsersLayout>{null}</UsersLayout> : <div>Logging in...</div>;
}

function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AdminDictProvider dict={mockAdminDict} locale="en">
      <AuthProvider>{children}</AuthProvider>
    </AdminDictProvider>
  );
}

describe('UsersPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    document.cookie = 'admin-authz=; Path=/; Max-Age=0; SameSite=Lax';

    mockApiPost.mockResolvedValue({
      accessToken: 'at',
      refreshToken: 'rt',
      expiresIn: 900,
      refreshExpiresIn: 86400,
      user: {
        id: 99,
        email: 'admin@test.com',
        firstname: 'Super',
        lastname: 'Admin',
        role: 'admin',
        onboardingCompleted: true,
      },
    });
  });

  it('renders the users heading', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Users' })).toBeInTheDocument();
    });
  });

  it('renders user list with names', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    });

    expect(screen.getByText('Bob Dupont')).toBeInTheDocument();
    expect(screen.getByText('Charlie Renard')).toBeInTheDocument();
  });

  it('shows search input and role filter', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Search...')).toBeInTheDocument();
    });

    expect(screen.getByDisplayValue('All roles')).toBeInTheDocument();
  });

  it('renders pagination when totalPages > 1', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    });

    expect(screen.getByText('Previous')).toBeInTheDocument();
    expect(screen.getByText('Next')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3 (25 total)')).toBeInTheDocument();
  });

  it('previous button is disabled on first page', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    });

    expect(screen.getByText('Previous')).toBeDisabled();
    expect(screen.getByText('Next')).not.toBeDisabled();
  });

  it('handles API error when loading users', async () => {
    mockApiGet.mockRejectedValueOnce(new Error('Server error'));

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('Could not load the users.')).toBeInTheDocument();
    });
  });

  it('shows empty state when no users found', async () => {
    mockApiGet.mockResolvedValueOnce({
      data: [],
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 0,
    });

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('No users found.')).toBeInTheDocument();
    });
  });

  it('calls API with search parameter when searching', async () => {
    mockApiGet.mockResolvedValueOnce(mockUsersPage1);

    render(
      <Providers>
        <AuthenticatedUsersPage />
      </Providers>,
    );

    await waitFor(() => {
      expect(screen.getByText('Alice Martin')).toBeInTheDocument();
    });

    mockApiGet.mockResolvedValueOnce({
      data: [makeUser({ id: 1, firstname: 'Alice', lastname: 'Martin', email: 'alice@test.com' })],
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
    });

    fireEvent.change(screen.getByPlaceholderText('Search...'), {
      target: { value: 'alice' },
    });

    await waitFor(
      () => {
        const lastCall = mockApiGet.mock.calls.at(-1)?.[0] as string;
        expect(lastCall).toContain('search=alice');
      },
      { timeout: 1000 },
    );
  });
});
