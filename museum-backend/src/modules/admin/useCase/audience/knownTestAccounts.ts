import { env } from '@src/config/env';

import type { KnownTestAccounts } from '@modules/admin/domain/audience/audience';

export const knownTestAccounts: KnownTestAccounts = {
  automated: env.smokeTestEmail,
  storeTester: env.storeDemoEmail,
};
