import type { AdminPersonDTO } from '@/lib/admin-types';

export const resolvedParams = (id: string): Promise<{ locale: string; id: string }> => {
  const value = { locale: 'en', id };
  return Object.assign(Promise.resolve(value), { status: 'fulfilled', value });
};

export const makeAdminPerson = (overrides: Partial<AdminPersonDTO> = {}): AdminPersonDTO => ({
  id: 1,
  email: 'user@test.com',
  firstname: 'Test',
  lastname: 'User',
  role: 'visitor',
  museumId: null,
  emailVerified: true,
  suspended: false,
  tier: 'free',
  guest: false,
  questions: 0,
  lastActivityAt: '2025-06-01T00:00:00Z',
  audience: { audience: 'visitor', reason: { kind: 'no_sign', network: null } },
  createdAt: '2025-01-01T00:00:00Z',
  updatedAt: '2025-06-01T00:00:00Z',
  ...overrides,
});

export const servePerson =
  (person: AdminPersonDTO) =>
  (url: string): Promise<unknown> =>
    Promise.resolve(
      url.includes('/visits?')
        ? { data: [], page: 1, limit: 20, total: 0, totalPages: 0 }
        : { user: person },
    );
