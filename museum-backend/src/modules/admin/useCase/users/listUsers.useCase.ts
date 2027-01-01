import { assertPagination } from '@shared/types/pagination';
import { nonEmpty } from '@shared/utils/defaults';

import type {
  AdminPersonDTO,
  IPeopleRepository,
  ListUsersFilters,
} from '@modules/admin/domain/people/people';
import type { PaginatedResult } from '@shared/types/pagination';

export class ListUsersUseCase {
  constructor(private readonly people: IPeopleRepository) {}

  async execute(filters: ListUsersFilters): Promise<PaginatedResult<AdminPersonDTO>> {
    const { page, limit } = assertPagination(filters.pagination);

    const sanitizedSearch = nonEmpty(filters.search?.trim().slice(0, 200));

    return await this.people.list({
      ...filters,
      search: sanitizedSearch,
      pagination: { page, limit },
    });
  }
}
