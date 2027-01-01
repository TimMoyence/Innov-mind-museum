import { ListUsersUseCase } from '@modules/admin/useCase/users/listUsers.useCase';
import { makePeopleRepo } from 'tests/helpers/admin/repo.fixtures';

describe('ListUsersUseCase', () => {
  it('throws for non-integer page', async () => {
    const useCase = new ListUsersUseCase(makePeopleRepo());
    await expect(useCase.execute({ pagination: { page: 0.5, limit: 20 } })).rejects.toThrow(
      'page must be a positive integer',
    );
  });

  it('throws for page < 1', async () => {
    const useCase = new ListUsersUseCase(makePeopleRepo());
    await expect(useCase.execute({ pagination: { page: 0, limit: 20 } })).rejects.toThrow(
      'page must be a positive integer',
    );
  });

  it('throws for limit > 100', async () => {
    const useCase = new ListUsersUseCase(makePeopleRepo());
    await expect(useCase.execute({ pagination: { page: 1, limit: 101 } })).rejects.toThrow(
      'limit must be between 1 and 100',
    );
  });

  it('delegates to repository with valid pagination', async () => {
    const repo = makePeopleRepo();
    const useCase = new ListUsersUseCase(repo);
    await useCase.execute({ pagination: { page: 1, limit: 20 } });
    expect(repo.list).toHaveBeenCalledWith({
      search: undefined,
      role: undefined,
      pagination: { page: 1, limit: 20 },
    });
  });

  it('trims and truncates search string', async () => {
    const repo = makePeopleRepo();
    const useCase = new ListUsersUseCase(repo);
    const longSearch = 'a'.repeat(250);
    await useCase.execute({ search: `  ${longSearch}  `, pagination: { page: 1, limit: 10 } });

    const calledWith = (repo.list as jest.Mock).mock.calls[0][0];
    expect(calledWith.search).toHaveLength(200);
  });

  it('converts empty search to undefined', async () => {
    const repo = makePeopleRepo();
    const useCase = new ListUsersUseCase(repo);
    await useCase.execute({ search: '   ', pagination: { page: 1, limit: 10 } });

    const calledWith = (repo.list as jest.Mock).mock.calls[0][0];
    expect(calledWith.search).toBeUndefined();
  });

  it('passes role filter through', async () => {
    const repo = makePeopleRepo();
    const useCase = new ListUsersUseCase(repo);
    await useCase.execute({ role: 'admin', pagination: { page: 1, limit: 10 } });

    const calledWith = (repo.list as jest.Mock).mock.calls[0][0];
    expect(calledWith.role).toBe('admin');
  });
});
