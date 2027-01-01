import { z } from 'zod';

import { KnownNetworkRepositoryPg } from '@modules/admin/adapters/secondary/pg/known-network.repository.pg';
import { isNetworkRange } from '@modules/admin/domain/audience/network-range';

import type { DataSource } from 'typeorm';

const GITHUB_META = 'https://api.github.com/meta';
const TIMEOUT_MS = 15_000;

const metaSchema = z.object({ actions: z.array(z.string().refine(isNetworkRange)).min(1) });

export async function refreshGithubNetworks(
  dataSource: DataSource,
  now = new Date(),
): Promise<{ rowsAffected: number }> {
  const response = await fetch(GITHUB_META, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const meta = metaSchema.safeParse(response.ok ? await response.json() : null);
  if (!meta.success) throw new Error(`github_networks_refused: HTTP ${String(response.status)}`);
  await new KnownNetworkRepositoryPg(dataSource).replaceGithub(meta.data.actions, now);
  return { rowsAffected: meta.data.actions.length };
}
