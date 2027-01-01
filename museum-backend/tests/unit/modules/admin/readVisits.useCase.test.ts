import { ReadVisitsUseCase } from '@modules/admin/useCase/users/readVisits.useCase';
import { auditService } from '@shared/audit';
import { makeAdminPersonDTO } from 'tests/helpers/admin/admin.fixtures';
import { makePeopleRepo } from 'tests/helpers/admin/repo.fixtures';

const PAGE = { page: 1, limit: 20 };
const OWNER = { actorId: 1, role: 'super_admin' as const };

describe('ReadVisitsUseCase', () => {
  const person = makeAdminPersonDTO({ id: 130 });
  const knownPeople = () => makePeopleRepo({ find: jest.fn().mockResolvedValue(person) });

  afterEach(() => jest.restoreAllMocks());

  it('records the reading before a super admin gets the texts', async () => {
    const people = knownPeople();
    const record = jest.spyOn(auditService, 'recordReading').mockResolvedValue();

    await new ReadVisitsUseCase(people).execute(130, PAGE, OWNER);

    expect(record).toHaveBeenCalledWith({
      actorId: 1,
      action: 'ADMIN_QUESTIONS_READ',
      targetType: 'user',
      targetId: '130',
    });
    expect(people.visits).toHaveBeenCalledWith(130, PAGE, true);
  });

  it('reads nothing when the reading cannot be recorded', async () => {
    const people = knownPeople();
    jest.spyOn(auditService, 'recordReading').mockRejectedValue(new Error('refused'));

    await expect(new ReadVisitsUseCase(people).execute(130, PAGE, OWNER)).rejects.toThrow(
      'refused',
    );
    expect(people.visits).not.toHaveBeenCalled();
  });

  it.each(['admin', 'moderator'] as const)('gives a %s the visits without texts', async (role) => {
    const people = knownPeople();
    const record = jest.spyOn(auditService, 'recordReading').mockResolvedValue();

    await new ReadVisitsUseCase(people).execute(130, PAGE, { actorId: 2, role });

    expect(record).not.toHaveBeenCalled();
    expect(people.visits).toHaveBeenCalledWith(130, PAGE, false);
  });

  it('records nothing for an unknown person', async () => {
    const record = jest.spyOn(auditService, 'recordReading').mockResolvedValue();

    await expect(
      new ReadVisitsUseCase(makePeopleRepo()).execute(404, PAGE, OWNER),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(record).not.toHaveBeenCalled();
  });
});
