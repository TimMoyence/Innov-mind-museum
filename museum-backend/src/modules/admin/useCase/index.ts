import { AppDataSource } from '@data/db/data-source';
import { AdminRepositoryPg } from '@modules/admin/adapters/secondary/pg/admin.repository.pg';
import { AudienceRepositoryPg } from '@modules/admin/adapters/secondary/pg/audience.repository.pg';
import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { PeopleRepositoryPg } from '@modules/admin/adapters/secondary/pg/people.repository.pg';
import { GetContentAnalyticsUseCase } from '@modules/admin/useCase/analytics/getContentAnalytics.useCase';
import { GetEngagementAnalyticsUseCase } from '@modules/admin/useCase/analytics/getEngagementAnalytics.useCase';
import { GetStatsUseCase } from '@modules/admin/useCase/analytics/getStats.useCase';
import { GetUsageAnalyticsUseCase } from '@modules/admin/useCase/analytics/getUsageAnalytics.useCase';
import { ChooseAudienceUseCase } from '@modules/admin/useCase/audience/chooseAudience.useCase';
import { KnownNetworksUseCase } from '@modules/admin/useCase/audience/knownNetworks.useCase';
import { knownTestAccounts } from '@modules/admin/useCase/audience/knownTestAccounts';
import { ListAuditLogsUseCase } from '@modules/admin/useCase/audit/listAuditLogs.useCase';
import { AdminReviewFacade } from '@modules/admin/useCase/facades/admin-review.facade';
import { AdminSupportFacade } from '@modules/admin/useCase/facades/admin-support.facade';
import { ListReportsUseCase } from '@modules/admin/useCase/reports/listReports.useCase';
import { ResolveReportUseCase } from '@modules/admin/useCase/reports/resolveReport.useCase';
import { ChangeUserRoleUseCase } from '@modules/admin/useCase/users/changeUserRole.useCase';
import { ChangeUserTierUseCase } from '@modules/admin/useCase/users/changeUserTier.useCase';
import { DeleteUserUseCase } from '@modules/admin/useCase/users/deleteUser.useCase';
import { GetUserByIdUseCase } from '@modules/admin/useCase/users/getUserById.useCase';
import { ListUsersUseCase } from '@modules/admin/useCase/users/listUsers.useCase';
import { ReadVisitsUseCase } from '@modules/admin/useCase/users/readVisits.useCase';
import { SuspendUserUseCase } from '@modules/admin/useCase/users/suspendUser.useCase';
import { UnsuspendUserUseCase } from '@modules/admin/useCase/users/unsuspendUser.useCase';
import { RefreshTokenRepositoryPg } from '@modules/auth/adapters/secondary/pg/refresh-token.repository.pg';
import {
  listAllReviewsUseCase as peerListAllReviewsUseCase,
  moderateReviewUseCase as peerModerateReviewUseCase,
} from '@modules/review/useCase';
import {
  listAllTicketsUseCase as peerListAllTicketsUseCase,
  updateTicketStatusUseCase as peerUpdateTicketStatusUseCase,
} from '@modules/support/useCase';

const adminRepository = new AdminRepositoryPg(AppDataSource, knownTestAccounts);
const peopleRepository = new PeopleRepositoryPg(AppDataSource, knownTestAccounts);
const adminRefreshTokenRepository = new RefreshTokenRepositoryPg(AppDataSource);

export const chooseAudienceUseCase = new ChooseAudienceUseCase(
  new AudienceRepositoryPg(AppDataSource, knownTestAccounts),
);
export const knownNetworksUseCase = new KnownNetworksUseCase(
  new KnownNetworkRepositoryPg(AppDataSource),
);
export const listUsersUseCase = new ListUsersUseCase(peopleRepository);
export const getUserByIdUseCase = new GetUserByIdUseCase(peopleRepository);
export const readVisitsUseCase = new ReadVisitsUseCase(peopleRepository);
export const changeUserRoleUseCase = new ChangeUserRoleUseCase(adminRepository);
export const changeUserTierUseCase = new ChangeUserTierUseCase(adminRepository);
export const suspendUserUseCase = new SuspendUserUseCase(adminRepository);
export const unsuspendUserUseCase = new UnsuspendUserUseCase(adminRepository);
export const deleteUserUseCase = new DeleteUserUseCase(
  adminRepository,
  adminRefreshTokenRepository,
);
export const listAuditLogsUseCase = new ListAuditLogsUseCase(adminRepository);
export const getStatsUseCase = new GetStatsUseCase(adminRepository);
export const listReportsUseCase = new ListReportsUseCase(adminRepository);
export const resolveReportUseCase = new ResolveReportUseCase(adminRepository);
export const getUsageAnalyticsUseCase = new GetUsageAnalyticsUseCase(adminRepository);
export const getContentAnalyticsUseCase = new GetContentAnalyticsUseCase(adminRepository);
export const getEngagementAnalyticsUseCase = new GetEngagementAnalyticsUseCase(adminRepository);

export const adminReviewFacade = new AdminReviewFacade(
  peerListAllReviewsUseCase,
  peerModerateReviewUseCase,
);
export const adminSupportFacade = new AdminSupportFacade(
  peerListAllTicketsUseCase,
  peerUpdateTicketStatusUseCase,
);
