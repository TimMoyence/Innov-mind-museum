import { createE2EHarness, type E2EHarness } from 'tests/helpers/e2e/e2e-app-harness';
import { registerAndLogin } from 'tests/helpers/e2e/e2e-auth.helpers';

const UNLIMITED = '100000000';
const SIMULTANEOUS_LOGINS = 25;

export interface LoadSession {
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
}

export interface LoadServer {
  harness: E2EHarness;
  sessions: LoadSession[];
}

const openSession = async (harness: E2EHarness): Promise<LoadSession> => {
  const { token, email, password, refreshToken } = await registerAndLogin(harness);
  await harness.dataSource.query(`UPDATE users SET tier = 'premium' WHERE email = $1`, [email]);
  return { email, password, accessToken: token, refreshToken };
};

export async function startLoadServer(sessionCount: number): Promise<LoadServer> {
  if (sessionCount < 1) throw new Error(`${sessionCount} session demandée`);
  const harness = await createE2EHarness({
    env: {
      RATE_LIMIT_IP: UNLIMITED,
      AUTH_LOGIN_ACCOUNT_RATE_LIMIT: UNLIMITED,
      AUTH_LOGOUT_RATE_LIMIT: UNLIMITED,
      FREE_TIER_DAILY_CHAT_LIMIT: UNLIMITED,
    },
  });
  try {
    const [{ setMonthlyQuotaRepo }, { PgMonthlyQuotaRepo }] = await Promise.all([
      import('@shared/middleware/monthly-session-quota.middleware'),
      import('@shared/middleware/monthly-session-quota.repo.pg'),
    ]);
    setMonthlyQuotaRepo(new PgMonthlyQuotaRepo(harness.dataSource));
    const sessions: LoadSession[] = [];
    while (sessions.length < sessionCount) {
      const length = Math.min(SIMULTANEOUS_LOGINS, sessionCount - sessions.length);
      sessions.push(...(await Promise.all(Array.from({ length }, () => openSession(harness)))));
    }
    return { harness, sessions };
  } catch (error) {
    await harness.stop();
    throw error;
  }
}
