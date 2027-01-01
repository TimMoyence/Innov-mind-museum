import { TypeOrmMuseumEnrichmentRepo } from '@modules/knowledge-extraction/adapters/secondary/pg/typeorm-museum-enrichment.repo';
import { WebPageRepositoryPg } from '@modules/knowledge-extraction/adapters/secondary/pg/web-page.repository.pg';
import { MuseumEnrichment } from '@modules/knowledge-extraction/domain/museum-enrichment/museum-enrichment.entity';
import { buildPageReader } from '@modules/knowledge-extraction/useCase/extraction/page-reader.service';
import { PageMemory } from '@modules/knowledge-extraction/useCase/lookup/page-memory.service';
import { setClock } from 'tests/helpers/clock';
import { createIntegrationHarness } from 'tests/helpers/integration/integration-harness';

import { NOW } from './read-page.fixtures';
import { aboutArtwork, aboutMuseum, FakeWeb, html } from './web.fixtures';

import type {
  ArtworkFacts,
  MuseumFacts,
  PageFacts,
} from '@modules/knowledge-extraction/domain/web-page/web-page.types';

export const GALLERY = 'https://nationalgallery.org.uk/paintings/arnolfini';
export const BLOG = 'https://carnet-dart.fr/arnolfini';
export const LOUVRE = 'https://louvre.fr/visiter';

export class GuideMemory {
  private readonly web = new FakeWeb();
  readonly wikidata = this.web.wikidata;
  kept!: PageMemory;
  private clear!: () => Promise<void>;
  private reader!: ReturnType<typeof buildPageReader>;
  private pages!: WebPageRepositoryPg;

  async open(): Promise<void> {
    const harness = await createIntegrationHarness();
    harness.scheduleStop();
    this.clear = harness.reset;
    this.web.install();
    this.pages = new WebPageRepositoryPg(harness.dataSource);
    this.reader = buildPageReader(this.pages, {
      openAiApiKey: 'sk-test',
      llmModel: 'gpt-4o-mini',
      timeoutMs: 5_000,
    });
    this.kept = new PageMemory(
      this.pages,
      new TypeOrmMuseumEnrichmentRepo(harness.dataSource.getRepository(MuseumEnrichment)),
    );
  }

  async empty(): Promise<void> {
    await this.clear();
    this.web.reset();
    this.passMinutes(0);
  }

  passMinutes(minutes: number): void {
    setClock(NOW.getTime() + minutes * 60_000);
  }

  close(): void {
    this.web.uninstall();
  }

  async read(url: string, facts: PageFacts): Promise<void> {
    this.web.serve(url, () => html(`Page ${url}`));
    this.web.aiFinds(facts);
    await this.reader.read(url);
  }

  async readArtwork(url: string, facts: Partial<ArtworkFacts>): Promise<void> {
    await this.read(url, aboutArtwork(facts));
  }

  async readMuseum(url: string, facts: Partial<MuseumFacts>): Promise<void> {
    await this.read(url, aboutMuseum(facts));
  }

  async readAgain(url: string): Promise<void> {
    await this.reader.read(url);
  }

  async purge(): Promise<void> {
    await this.pages.prune(new Date());
  }

  async isKnown(url: string): Promise<boolean> {
    return (await this.pages.findByAddress(url)) !== null;
  }

  async isFresh(url: string): Promise<boolean> {
    return Boolean((await this.pages.findByAddress(url))?.readAt);
  }
}
