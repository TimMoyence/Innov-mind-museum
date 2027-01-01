import type { IAdminRepository } from '@modules/admin/domain/admin/admin.repository.interface';
import type { IPeopleRepository } from '@modules/admin/domain/people/people';

const emptyPage = () =>
  jest.fn().mockResolvedValue({ data: [], total: 0, page: 1, limit: 20, totalPages: 0 });

export const makePeopleRepo = (overrides: Partial<IPeopleRepository> = {}): IPeopleRepository => ({
  list: emptyPage(),
  find: jest.fn().mockResolvedValue(null),
  visits: emptyPage(),
  ...overrides,
});

export const makeAdminRepo = (overrides: Partial<IAdminRepository> = {}): IAdminRepository => {
  const repository: IAdminRepository = {
    ...baseAdminRepo(),
    withPrivilegedAccountsLock: (work) => work(repository),
    ...overrides,
  };
  return repository;
};

const baseAdminRepo = (): Omit<IAdminRepository, 'withPrivilegedAccountsLock'> => ({
  getUserById: jest.fn().mockResolvedValue(null),
  changeUserRole: jest.fn().mockResolvedValue(null),
  changeUserTier: jest.fn().mockResolvedValue(null),
  suspendUser: jest.fn().mockResolvedValue(null),
  unsuspendUser: jest.fn().mockResolvedValue(null),
  softDeleteUser: jest.fn().mockResolvedValue(null),
  restoreUser: jest.fn().mockResolvedValue(undefined),
  countActiveAccounts: jest.fn().mockResolvedValue(0),
  listAuditLogs: emptyPage(),
  getStats: jest.fn(),
  listReports: emptyPage(),
  resolveReport: jest.fn().mockResolvedValue(null),
  getUsageAnalytics: jest.fn(),
  getContentAnalytics: jest.fn(),
  getEngagementAnalytics: jest.fn(),
});
