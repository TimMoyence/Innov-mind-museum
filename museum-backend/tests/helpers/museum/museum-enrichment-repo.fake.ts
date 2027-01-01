import { TypeOrmMuseumEnrichmentCacheAdapter } from '@modules/museum/adapters/secondary/enrichment/typeorm-museum-enrichment-cache.adapter';

import type { Museum } from '@modules/museum/domain/museum/museum.entity';
import type { DataSource } from 'typeorm';

export interface FakeMuseumRow {
  museumId: number | null;
  locale: string;
  openingHours: Record<string, unknown> | null;
  [key: string]: unknown;
}

function makeFakeRepo() {
  const saved: FakeMuseumRow[] = [];
  let existing: FakeMuseumRow | null = null;
  const qb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    delete: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected: 0 }),
    getOne: jest.fn(async () => existing),
    getMany: jest.fn(async () => []),
  };

  return {
    saved,
    setExisting: (row: FakeMuseumRow | null) => {
      existing = row;
    },
    createQueryBuilder: jest.fn(() => qb),
    create: jest.fn((row: FakeMuseumRow) => ({ ...row })),
    save: jest.fn(async (row: FakeMuseumRow) => {
      saved.push(row);
      return row;
    }),
    findOne: jest.fn(async () => ({ id: 42, name: 'Test Museum' })),
  };
}

export function makeEnrichmentCacheAdapter() {
  const enrichmentRepo = makeFakeRepo();
  const museumRepo = makeFakeRepo();
  let getRepoCallIndex = 0;
  const fakeDataSource = {
    getRepository: jest.fn(() => {
      getRepoCallIndex += 1;
      return getRepoCallIndex === 1 ? enrichmentRepo : museumRepo;
    }),
  } as unknown as DataSource;
  const adapter = new TypeOrmMuseumEnrichmentCacheAdapter(
    fakeDataSource,
    {} as unknown as typeof Museum,
  );
  return { adapter, enrichmentRepo, museumRepo };
}
