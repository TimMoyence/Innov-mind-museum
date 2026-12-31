import 'dotenv/config';
import 'reflect-metadata';

import bcrypt from 'bcrypt';

import { AppDataSource } from '@data/db/data-source';
import { User } from '@modules/auth/domain/user/user.entity';
import { BCRYPT_ROUNDS } from '@shared/security/bcrypt';
import { hashEmailTokenForLookup } from '@shared/security/single-use-email-token';

import { createSmokeAccount } from './seed-smoke-account';

const EMAIL = process.env.E2E_LOGIN_EMAIL ?? 'e2e-test-login@test.musaium.dev';
const PASSWORD = process.env.E2E_LOGIN_PASSWORD ?? 'TestPassword123!';
const EXHAUST_QUOTA = process.env.E2E_EXHAUST_QUOTA === '1';
const LINK_TOKENS = process.env.E2E_LINK_TOKENS;
const ONE_DAY_MS = 86_400_000;

const linkTokens = (pages: string): Partial<User> => {
  const hashOf = Object.fromEntries(
    pages.split(' ').map((entry) => {
      const [page = '', token = ''] = entry.split('=');
      return [page, hashEmailTokenForLookup(token)];
    }),
  );
  const expires = new Date(Date.now() + ONE_DAY_MS);
  return {
    verification_token: hashOf['verify-email'],
    verification_token_expires: expires,
    email_change_token: hashOf['confirm-email-change'],
    email_change_token_expiry: expires,
    pending_email: EMAIL,
    reset_token: hashOf['reset-password'],
    reset_token_expires: expires,
  };
};

const closedVisitDayOfThisMonth = (): Date => {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - ONE_DAY_MS);
  return dayAgo.getUTCMonth() === now.getUTCMonth()
    ? dayAgo
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1) - 1);
};

const resolveFreeTierLimit = (): number => {
  const raw = Number(process.env.FREE_TIER_MONTHLY_SESSION_LIMIT);
  return Number.isFinite(raw) && raw > 0 ? raw : 3;
};

async function main(): Promise<void> {
  if (process.env.E2E_SEED_ALLOW !== '1') {
    throw new Error('seed-e2e-maestro-account: refusing to run without E2E_SEED_ALLOW=1');
  }
  const dbHost = process.env.DB_HOST ?? '';
  if (!['db', 'localhost', '127.0.0.1'].includes(dbHost)) {
    throw new Error(
      `seed-e2e-maestro-account: DB_HOST="${dbHost}" is not local — refusing (set E2E_SEED_ALLOW=1 only against a local stack)`,
    );
  }

  await AppDataSource.initialize();
  try {
    const { userId } = await createSmokeAccount(AppDataSource, { email: EMAIL });

    const passwordHash = await bcrypt.hash(PASSWORD, BCRYPT_ROUNDS);
    await AppDataSource.getRepository(User).update(
      { id: userId },
      { password: passwordHash, ...(LINK_TOKENS ? linkTokens(LINK_TOKENS) : {}) },
    );

    if (EXHAUST_QUOTA) {
      const limit = resolveFreeTierLimit();
      const openedAt = closedVisitDayOfThisMonth();
      await AppDataSource.query(
        `UPDATE "users"
            SET "tier" = 'free',
                "sessions_month_count" = $2,
                "visit_day_started_at" = $3
          WHERE "id" = $1`,
        [userId, limit, openedAt],
      );
      console.log(
        `[seed-e2e-maestro-account] ${EMAIL} ready (id=${userId}, verified, consented, fixed password) ` +
          `— QUOTA EXHAUSTED (tier=free, sessions_month_count=${limit}, visit_day_started_at=${openedAt.toISOString()}; next POST /api/sessions → 402)`,
      );
    } else {
      console.log(
        `[seed-e2e-maestro-account] ${EMAIL} ready (id=${userId}, verified, consented, fixed password)`,
      );
    }
  } finally {
    await AppDataSource.destroy();
  }
}

main().catch((err: unknown) => {
  console.error('[seed-e2e-maestro-account] FAILED:', err);
  process.exit(1);
});
