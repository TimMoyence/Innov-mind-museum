import { UserRole } from '@modules/auth/domain/user/user-role';
import { auditService, AUDIT_ADMIN_QUESTIONS_READ } from '@shared/audit';
import { notFound } from '@shared/errors/app.error';
import { assertPagination } from '@shared/types/pagination';

import type { AdminVisitDTO, IPeopleRepository } from '@modules/admin/domain/people/people';
import type { Actor } from '@modules/admin/useCase/audience/knownNetworks.useCase';
import type { PaginatedResult, PaginationParams } from '@shared/types/pagination';

export class ReadVisitsUseCase {
  constructor(private readonly people: IPeopleRepository) {}

  async execute(
    personId: number,
    pagination: PaginationParams,
    { role, ...actor }: Actor & { role: UserRole },
  ): Promise<PaginatedResult<AdminVisitDTO>> {
    const page = assertPagination(pagination);
    if (!(await this.people.find(personId))) throw notFound('User not found');

    const readsTexts = role === UserRole.SUPER_ADMIN;
    if (readsTexts) {
      await auditService.recordReading({
        ...actor,
        action: AUDIT_ADMIN_QUESTIONS_READ,
        targetType: 'user',
        targetId: String(personId),
      });
    }
    return await this.people.visits(personId, page, readsTexts);
  }
}
