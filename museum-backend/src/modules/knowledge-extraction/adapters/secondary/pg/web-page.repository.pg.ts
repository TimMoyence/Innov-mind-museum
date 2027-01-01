import {
  lastRetryableAttempt,
  oldestFreshReading,
} from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { WebPage } from '@modules/knowledge-extraction/domain/web-page/web-page.entity';

import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type { ReadPage } from '@modules/knowledge-extraction/domain/web-page/web-page.types';
import type { DataSource, EntityManager } from 'typeorm';

const forgetOtherPagesAt = async (
  manager: EntityManager,
  url: string,
  askedUrl: string,
): Promise<void> => {
  await manager.query(`DELETE FROM "web_page" WHERE "url" = $1 AND "url" <> $2`, [askedUrl, url]);
  await manager.query(
    `UPDATE "web_page" SET "aliases" = array_remove(array_remove("aliases", $1), $2)
     WHERE "url" <> $2 AND "aliases" && ARRAY[$1, $2]::text[]`,
    [askedUrl, url],
  );
};

const addAlias = async (manager: EntityManager, url: string, askedUrl: string): Promise<void> => {
  if (url === askedUrl) return;
  await manager.query(
    `UPDATE "web_page" SET "aliases" = array_append("aliases", $2)
     WHERE "url" = $1 AND NOT ($2 = ANY("aliases"))`,
    [url, askedUrl],
  );
};

export class WebPageRepositoryPg implements WebPageRepoPort {
  constructor(private readonly dataSource: DataSource) {}

  async findByAddress(url: string): Promise<WebPage | null> {
    return await this.dataSource
      .getRepository(WebPage)
      .createQueryBuilder('page')
      .where('page.url = :url OR :url = ANY(page.aliases)', { url })
      .getOne();
  }

  async findNamed(name: string): Promise<ReadPage[]> {
    const pages = await this.dataSource
      .getRepository(WebPage)
      .createQueryBuilder('page')
      .where(`LOWER(page.artwork->>'title') = LOWER(:name)`, { name: name.trim() })
      .orWhere(`LOWER(page.museum->>'name') = LOWER(:name)`)
      .getMany();
    return pages.flatMap(({ url, readAt, artwork, museum }) =>
      readAt ? [{ url, readAt, artwork, museum }] : [],
    );
  }

  async saveReading({ url, readAt, artwork, museum }: ReadPage, askedUrl: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await forgetOtherPagesAt(manager, url, askedUrl);
      await manager
        .getRepository(WebPage)
        .upsert({ url, readAt, attemptedAt: readAt, artwork, museum }, ['url']);
      await addAlias(manager, url, askedUrl);
    });
  }

  async rememberRedirect(url: string, askedUrl: string): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await forgetOtherPagesAt(manager, url, askedUrl);
      await addAlias(manager, url, askedUrl);
    });
  }

  async claimAttempt(url: string, now: Date): Promise<boolean> {
    const claimed = await this.dataSource.query<unknown[]>(
      `INSERT INTO "web_page" ("url", "attemptedAt") VALUES ($1, $2)
       ON CONFLICT ("url") DO UPDATE SET "attemptedAt" = EXCLUDED."attemptedAt"
       WHERE "web_page"."attemptedAt" <= $3
       RETURNING "url"`,
      [url, now, lastRetryableAttempt(now)],
    );
    return claimed.length > 0;
  }

  async prune(now: Date): Promise<number> {
    const expired = oldestFreshReading(now);
    const pages = this.dataSource.getRepository(WebPage);
    const removed = await pages
      .createQueryBuilder()
      .delete()
      .where('("readAt" IS NULL OR "readAt" <= :expired) AND "attemptedAt" <= :retryable', {
        expired,
        retryable: lastRetryableAttempt(now),
      })
      .execute();
    await pages
      .createQueryBuilder()
      .update()
      .set({ readAt: () => 'NULL', artwork: () => 'NULL', museum: () => 'NULL' })
      .where('"readAt" <= :expired', { expired })
      .execute();
    return removed.affected ?? 0;
  }
}
