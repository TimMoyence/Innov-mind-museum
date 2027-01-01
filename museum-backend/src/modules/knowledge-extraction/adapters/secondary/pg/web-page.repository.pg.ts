import {
  lastRetryableAttempt,
  oldestFreshReading,
} from '@modules/knowledge-extraction/domain/web-page/page-freshness';
import { WebPage } from '@modules/knowledge-extraction/domain/web-page/web-page.entity';

import type { WebPageRepoPort } from '@modules/knowledge-extraction/domain/ports/web-page-repo.port';
import type {
  NamedPage,
  PageNames,
} from '@modules/knowledge-extraction/domain/web-page/named-page.types';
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

const CONTESTED = {
  readAt: () => 'NULL',
  artwork: () => 'NULL',
  museum: () => 'NULL',
};

const FORGOTTEN = {
  ...CONTESTED,
  artworkNames: [],
  artistNames: [],
  museumNames: [],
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

  async findNamed(names: readonly string[]): Promise<NamedPage[]> {
    return await this.dataSource
      .getRepository(WebPage)
      .createQueryBuilder('page')
      .where('(page.artworkNames && :names OR page.museumNames && :names)', { names })
      .orderBy('page.url')
      .getMany();
  }

  async saveReading(page: ReadPage & PageNames, askedUrl: string): Promise<void> {
    const { url } = page;
    await this.dataSource.transaction(async (manager) => {
      await forgetOtherPagesAt(manager, url, askedUrl);
      await manager.getRepository(WebPage).upsert({ ...page, attemptedAt: page.readAt }, ['url']);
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

  async expire(urls: readonly string[], answeredAt: Date): Promise<void> {
    await this.dataSource
      .getRepository(WebPage)
      .createQueryBuilder()
      .update()
      .set({ ...CONTESTED, attemptedAt: lastRetryableAttempt(new Date()) })
      .where('"url" = ANY(:urls) AND "readAt" <= :answeredAt', { urls, answeredAt })
      .execute();
  }

  async prune(now: Date): Promise<number> {
    const expired = oldestFreshReading(now);
    const pages = this.dataSource.getRepository(WebPage);
    const removed = await pages
      .createQueryBuilder()
      .delete()
      .where('"attemptedAt" <= :retryable', { retryable: lastRetryableAttempt(now) })
      .andWhere(
        `("readAt" <= :expired OR "attemptedAt" <= :expired
          OR ("readAt" IS NULL AND cardinality("artworkNames" || "museumNames") = 0))`,
        { expired },
      )
      .execute();
    await pages
      .createQueryBuilder()
      .update()
      .set(FORGOTTEN)
      .where('"readAt" <= :expired', { expired })
      .execute();
    return removed.affected ?? 0;
  }
}
