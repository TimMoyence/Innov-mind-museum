import type { AdminUserDTO } from '@modules/admin/domain/admin/admin.types';
import type { Audience, PersonAudience } from '@modules/admin/domain/audience/audience';
import type { UserRole } from '@modules/auth/domain/user/user-role';
import type { PaginatedResult, PaginationParams } from '@shared/types/pagination';

export interface AdminPersonDTO extends Omit<AdminUserDTO, 'email' | 'deletedAt'> {
  email: string | null;
  guest: boolean;
  audience: PersonAudience;
  questions: number;
  lastActivityAt: string;
}

export interface AskedQuestionDTO {
  id: string;
  askedAt: string;
  text: string | null;
  withPhoto: boolean;
}

export interface AdminVisitDTO {
  id: string;
  museumName: string | null;
  lastQuestionAt: string;
  questions: number;
  title: string | null;
  asked: AskedQuestionDTO[] | null;
}

export interface ListUsersFilters {
  search?: string;
  role?: UserRole;
  audience?: Audience;
  withNetworkNames?: boolean;
  pagination: PaginationParams;
}

export interface IPeopleRepository {
  list(filters: ListUsersFilters): Promise<PaginatedResult<AdminPersonDTO>>;

  find(personId: number, withNetworkNames?: boolean): Promise<AdminPersonDTO | null>;

  visits(
    personId: number,
    pagination: PaginationParams,
    withTexts: boolean,
  ): Promise<PaginatedResult<AdminVisitDTO>>;
}
