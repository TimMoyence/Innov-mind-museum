import {
  createIntegrationHarness,
  type IntegrationHarness,
} from 'tests/helpers/integration/integration-harness';

import { seedMuseums } from '../../../../scripts/seed-museums';

import type { MigrationInterface } from 'typeorm';

const LATER_MIGRATION = 'RememberReadWebPages';
const SLUG = 'test-tenant-42';
const LONG_AGO = '2026-06-01T10:00:00.000Z';
const RECENT = '2026-12-01T10:00:00.000Z';
const MUSEUM_SLUG_INDEX = 'UQ_museums_slug';
const ARTWORK_INDEX = 'IDX_artwork_knowledge_title_artist_locale';
const SHEET_INDEX = 'IDX_museum_enrichment_name_locale';

describe('RepairTextIndexes [integration, real PG]', () => {
  jest.setTimeout(300_000);

  let harness: IntegrationHarness;

  const sql = async <T = Record<string, unknown>>(query: string, params?: unknown[]) =>
    await harness.dataSource.query<T[]>(query, params);

  const migration = (name = 'RepairTextIndexes'): MigrationInterface => {
    const found = harness.dataSource.migrations.find((m) => m.name?.startsWith(name));
    expect(found?.name).toContain(name);
    return found!;
  };

  const play = async (direction: 'up' | 'down', name?: string): Promise<void> => {
    const runner = harness.dataSource.createQueryRunner();
    try {
      await runner.startTransaction();
      await (direction === 'up' ? migration(name).up(runner) : migration(name).down(runner));
      await runner.commitTransaction();
    } catch (error) {
      await runner.rollbackTransaction();
      throw error;
    } finally {
      await runner.release();
    }
  };

  const setMaintained = async (index: string, maintained: boolean) =>
    await sql(`UPDATE pg_index SET indisready = $2 WHERE indexrelid = $1::regclass`, [
      `"${index}"`,
      maintained,
    ]);

  const behindFaultyIndex = async (
    indexes: string[],
    write: () => Promise<unknown>,
  ): Promise<void> => {
    for (const index of indexes) await setMaintained(index, false);
    try {
      await write();
    } finally {
      for (const index of indexes) await setMaintained(index, true);
    }
  };

  const addMuseum = async (
    id: number,
    slug: string,
    { name = `Musée ${id}`, active = true, qid = null as string | null } = {},
  ) =>
    await sql(
      `INSERT INTO "museums" (id, name, slug, "museumType", is_active, version, wikidata_qid)
         VALUES ($1, $2, $3, 'general', $4, 1, $5)`,
      [id, name, slug, active, qid],
    );

  const addTwin = async (id: number, options: Parameters<typeof addMuseum>[2] = {}) => {
    await behindFaultyIndex([MUSEUM_SLUG_INDEX], () => addMuseum(id, SLUG, options));
  };

  const addUser = async (email: string, museumId: number | null = null): Promise<number> => {
    const [row] = await sql<{ id: number }>(
      `INSERT INTO "users" (email, password, role, museum_id) VALUES ($1, 'h', 'visitor', $2) RETURNING id`,
      [email, museumId],
    );
    return row.id;
  };

  const addSheet = async (
    museumId: number | null,
    name: string,
    fetchedAt = LONG_AGO,
    locale = 'fr',
  ) =>
    await sql(
      `INSERT INTO "museum_enrichment" ("museumId", name, locale, confidence, "fetchedAt")
         VALUES ($1, $2, $3, 1, $4)`,
      [museumId, name, locale, fetchedAt],
    );

  const sheets = async () =>
    await sql<{ museumId: number | null; name: string; fetchedAt: Date }>(
      `SELECT "museumId", name, "fetchedAt" FROM "museum_enrichment" ORDER BY "museumId" NULLS LAST, name`,
    );

  const addArtwork = async (
    title: string,
    artist: string | null,
    { needsReview = false, updatedAt = LONG_AGO } = {},
  ) =>
    await sql(
      `INSERT INTO "artwork_knowledge" (title, artist, locale, description, confidence, "needsReview", "updatedAt")
         VALUES ($1, $2, 'en', 'd', 1, $3, $4)`,
      [title, artist, needsReview, updatedAt],
    );

  const museumIds = async (slug = SLUG) =>
    (
      await sql<{ id: number }>(`SELECT id FROM "museums" WHERE slug || '' = $1 ORDER BY id`, [
        slug,
      ])
    ).map((m) => m.id);

  const filesOf = async (condition: string) =>
    Object.fromEntries(
      (
        await sql<{ name: string; file: string }>(
          `SELECT c.relname AS name, pg_relation_filenode(c.oid)::text AS file
             FROM pg_index i
             JOIN pg_class c ON c.oid = i.indexrelid
             JOIN pg_am a ON a.oid = c.relam
             JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public' AND (${condition})`,
        )
      ).map((r) => [r.name, r.file]),
    );

  beforeAll(async () => {
    harness = await createIntegrationHarness();
    harness.scheduleStop();
  });

  beforeEach(async () => {
    await harness.reset();
    await play('down', LATER_MIGRATION);
    await play('down');
  });

  afterEach(async () => {
    const tables = await sql<{ name: string }>(
      `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'migrations'`,
    );
    const names = tables.map(({ name }) => `"${name}"`).join(', ');
    await sql(`TRUNCATE TABLE ${names} CASCADE`);
    await play('down');
    await play('up');
    await play('up', LATER_MIGRATION);
  });

  describe('BASE-1 · les musées en double sont réunis', () => {
    it('BASE-1 · le plus ancien garde son nom et reçoit conversation, avis, compte et questions', async () => {
      await addTwin(819, { name: 'Doublon' });
      const userId = await addUser('visiteur@test.fr', 819);
      await sql(
        `INSERT INTO "chat_sessions" ("userId", museum_id, "updatedAt", version) VALUES ($1, 819, $2, 7)`,
        [userId, LONG_AGO],
      );
      await sql(
        `INSERT INTO "reviews" ("userId", "userName", rating, comment, museum_id) VALUES ($1, 'V', 5, 'Bien', 819)`,
        [userId],
      );
      await sql(
        `INSERT INTO "museum_qa_seed" ("museumId", locale, question, answer) VALUES ('819', 'fr', 'q', 'r')`,
      );
      await sql(
        `INSERT INTO "audit_logs" (action, actor_type, target_type, target_id, row_hash) VALUES ('test', 'system', 'museum', '819', 'h')`,
      );
      const auditBefore = await sql(`SELECT * FROM "audit_logs"`);

      await play('up');

      expect(await museumIds()).toEqual([42]);
      expect(await sql(`SELECT name FROM "museums" WHERE id = 42`)).toEqual([
        { name: 'Test Tenant 42' },
      ]);
      expect(await sql(`SELECT museum_id, "updatedAt", version FROM "chat_sessions"`)).toEqual([
        { museum_id: 42, updatedAt: new Date(LONG_AGO), version: 7 },
      ]);
      expect(await sql(`SELECT museum_id FROM "reviews"`)).toEqual([{ museum_id: 42 }]);
      expect(await sql(`SELECT museum_id FROM "users" WHERE id = $1`, [userId])).toEqual([
        { museum_id: 42 },
      ]);
      expect(await sql(`SELECT "museumId" FROM "museum_qa_seed"`)).toEqual([{ museumId: '42' }]);
      expect(await sql(`SELECT * FROM "audit_logs"`)).toEqual(auditBefore);
    });

    it('BASE-1 · un musée désactivé reste désactivé, et trois doublons n’en laissent qu’un', async () => {
      await sql(`UPDATE "museums" SET is_active = false WHERE id = 42`);
      await addTwin(819);
      await addTwin(820);

      await play('up');

      expect(await museumIds()).toEqual([42]);
      expect(await sql(`SELECT is_active FROM "museums" WHERE id = 42`)).toEqual([
        { is_active: false },
      ]);
    });

    it('BASE-1 · l’ancien serveur ne peut plus lire un musée pendant la réunion', async () => {
      await addTwin(819);
      const elsewhere = harness.dataSource.createQueryRunner();
      await elsewhere.query(`SET lock_timeout = '200ms'`);
      const runner = harness.dataSource.createQueryRunner();
      await runner.startTransaction();
      const query = runner.query.bind(runner);
      const readings: Promise<unknown>[] = [];
      jest.spyOn(runner, 'query').mockImplementation(async (statement, parameters) => {
        if (statement.startsWith('DELETE FROM "museums"')) {
          const reading = elsewhere
            .query(`SELECT 1 FROM "museums" WHERE id = 819`)
            .catch((error: unknown) => (error as { code: string }).code);
          readings.push(reading);
          await reading;
        }
        return (await query(statement, parameters)) as unknown;
      });

      await migration().up(runner);
      await runner.commitTransaction();

      expect(await Promise.all(readings)).toEqual(['55P03']);
      await elsewhere.query(`RESET lock_timeout`);
      await elsewhere.release();
      await runner.release();
    });

    it('BASE-1 · sans doublon rien ne change, et deux homonymes de slugs différents restent', async () => {
      await addMuseum(43, 'autre-slug', { name: 'Test Tenant 42' });
      const before = await sql(`SELECT * FROM "museums" ORDER BY id`);

      await play('up');

      expect(await sql(`SELECT * FROM "museums" ORDER BY id`)).toEqual(before);
    });
  });

  describe('BASE-2 · les index de texte redeviennent justes', () => {
    it('BASE-2 · une entrée manquante revient : même slug refusé, compte retrouvé par son e-mail', async () => {
      const emailIndexes = Object.keys(
        await filesOf(`i.indrelid = '"users"'::regclass AND 100 = ANY(i.indcollation::oid[])`),
      );
      await behindFaultyIndex([MUSEUM_SLUG_INDEX], () => addMuseum(50, 'slug-perdu'));
      await behindFaultyIndex(emailIndexes, () => addUser('perdu@test.fr'));

      await play('up');

      await expect(addMuseum(51, 'slug-perdu')).rejects.toMatchObject({ code: '23505' });
      const found = await harness.dataSource.transaction(async (manager) => {
        await manager.query(`SET LOCAL enable_seqscan = off`);
        return await manager.query<{ email: string }[]>(
          `SELECT email FROM "users" WHERE email = 'perdu@test.fr'`,
        );
      });
      expect(found).toEqual([{ email: 'perdu@test.fr' }]);
    });

    it('BASE-2 · les connaissances en double sont réduites, la ligne relue d’abord', async () => {
      await addArtwork('The Creation of Adam', 'Michelangelo', { needsReview: false });
      await behindFaultyIndex([ARTWORK_INDEX], () =>
        addArtwork('The Creation of Adam', 'Michelangelo', {
          needsReview: true,
          updatedAt: RECENT,
        }),
      );
      await addArtwork('Sans auteur', null);
      await addArtwork('Sans auteur', null);

      await play('up');

      expect(
        await sql(`SELECT title, "needsReview" FROM "artwork_knowledge" ORDER BY title`),
      ).toEqual([
        { title: 'Sans auteur', needsReview: false },
        { title: 'Sans auteur', needsReview: false },
        { title: 'The Creation of Adam', needsReview: false },
      ]);
    });

    it('BASE-2 · mots-clés, pages lues et copies de Wikidata gardent la ligne la plus récente', async () => {
      const addKeyword = (updatedAt: string) =>
        sql(
          `INSERT INTO "art_keywords" (keyword, locale, "updatedAt") VALUES ('fresque', 'fr', $1)`,
          [updatedAt],
        );
      const addPage = (scrapedAt: string) =>
        sql(
          `INSERT INTO "extracted_content" (url, title, "textContent", "contentHash", "scrapedAt") VALUES ('https://a.test/x', 't', 'c', 'h', $1)`,
          [scrapedAt],
        );
      const addDump = (updatedAt: string) =>
        sql(
          `INSERT INTO "wikidata_kb_dump" (search_term, language, facts, updated_at) VALUES ('joconde', 'fr', '{}', $1)`,
          [updatedAt],
        );
      const pageIndexes = Object.keys(
        await filesOf(
          `i.indisunique AND NOT i.indisprimary AND i.indrelid = '"extracted_content"'::regclass`,
        ),
      );
      await Promise.all([addKeyword(RECENT), addPage(RECENT), addDump(RECENT)]);
      await behindFaultyIndex(
        ['UQ_art_keywords_keyword_locale', 'uq_wikidata_kb_dump_search_lang', ...pageIndexes],
        () => Promise.all([addKeyword(LONG_AGO), addPage(LONG_AGO), addDump(LONG_AGO)]),
      );

      await play('up');

      const recent = [{ at: new Date(RECENT) }];
      expect(await sql(`SELECT "updatedAt" AS at FROM "art_keywords"`)).toEqual(recent);
      expect(await sql(`SELECT "scrapedAt" AS at FROM "extracted_content"`)).toEqual(recent);
      expect(await sql(`SELECT updated_at AS at FROM "wikidata_kb_dump"`)).toEqual(recent);
    });

    it('BASE-2 · une ligne du web et celles de musées homonymes restent, leurs doublons partent', async () => {
      await addMuseum(43, 'homonyme');
      await addSheet(42, 'Musée du Louvre', RECENT);
      await behindFaultyIndex([SHEET_INDEX], async () => {
        await addSheet(42, 'Musée du Louvre');
        await addSheet(43, 'Musée du Louvre');
        await addSheet(null, 'Musée du Louvre');
        await addSheet(null, 'Musée du Louvre', RECENT);
      });

      await play('up');

      expect(await sheets()).toEqual([
        { museumId: 42, name: 'Musée du Louvre', fetchedAt: new Date(RECENT) },
        { museumId: 43, name: 'Musée du Louvre', fetchedAt: new Date(LONG_AGO) },
        { museumId: null, name: 'Musée du Louvre', fetchedAt: new Date(RECENT) },
      ]);
    });

    it('BASE-2 · la fiche d’un musée en double suit le musée gardé', async () => {
      await addTwin(819);
      await addSheet(42, 'Ancienne');
      await addSheet(819, 'Récente', RECENT);

      await play('up');

      expect(await sheets()).toEqual([
        { museumId: 42, name: 'Récente', fetchedAt: new Date(RECENT) },
      ]);
    });

    it('BASE-2 · fiches et œuvres de même nom sur deux musées réunis ne bloquent rien', async () => {
      await addTwin(819);
      await addSheet(42, 'Musée du Louvre');
      await addArtwork('La Joconde', 'Léonard de Vinci', { needsReview: true });
      await behindFaultyIndex([SHEET_INDEX, ARTWORK_INDEX], async () => {
        await addSheet(819, 'Musée du Louvre', RECENT);
        await addArtwork('La Joconde', 'Léonard de Vinci');
        await sql(`UPDATE "artwork_knowledge" SET museum_id = 819 WHERE NOT "needsReview"`);
      });

      await play('up');

      expect(await sheets()).toEqual([
        { museumId: 42, name: 'Musée du Louvre', fetchedAt: new Date(RECENT) },
      ]);
      expect(await sql(`SELECT museum_id, "needsReview" FROM "artwork_knowledge"`)).toEqual([
        { museum_id: 42, needsReview: false },
      ]);
    });

    it('BASE-2 · les index de texte sont refaits, jamais les vectoriels, les nombres ni les uuid', async () => {
      const text = `100 = ANY(i.indcollation::oid[])`;
      const others = `NOT (${text})`;
      const textBefore = await filesOf(text);
      const othersBefore = await filesOf(others);
      expect(
        await sql(
          `SELECT 1 FROM pg_class c JOIN pg_am a ON a.oid = c.relam WHERE a.amname = 'hnsw' LIMIT 1`,
        ),
      ).toHaveLength(1);

      await play('up');

      expect(await filesOf(others)).toEqual(othersBefore);
      const textAfter = await filesOf(text);
      const files = new Set(Object.values(textBefore));
      expect(Object.values(textAfter).filter((file) => files.has(file))).toEqual([]);
    });

    it('BASE-2 · rejouer les données de départ n’ajoute plus aucun musée', async () => {
      await seedMuseums(harness.dataSource);
      await behindFaultyIndex([MUSEUM_SLUG_INDEX], () => addMuseum(819, 'musee-du-louvre'));

      await play('up');
      const { totalInDb } = await seedMuseums(harness.dataSource);

      const [{ slugs }] = await sql<{ slugs: number }>(
        `SELECT count(DISTINCT slug)::int AS slugs FROM "museums"`,
      );
      expect(totalInDb).toBe(slugs);
      expect(await museumIds('musee-du-louvre')).toHaveLength(1);
    });
  });

  describe('BASE-3 · un doublon non réparable arrête tout', () => {
    const emailIndexes = async () =>
      Object.keys(
        await filesOf(
          `i.indisunique AND i.indrelid = '"users"'::regclass AND 100 = ANY(i.indcollation::oid[])`,
        ),
      );

    const refusal = async (): Promise<string> => {
      try {
        await play('up');
      } catch (error) {
        return (error as Error).message;
      }
      return 'aucun refus';
    };

    it('BASE-3 · deux comptes de même e-mail : rien ne change, le message nomme l’index et le nombre', async () => {
      await addTwin(819);
      await addUser('double@test.fr');
      await behindFaultyIndex(await emailIndexes(), () => addUser('double@test.fr'));

      const message = await refusal();

      expect(message).toMatch(/idx_users_email_lower : 1\b/);
      expect(message).not.toContain('double@test.fr');
      expect(await museumIds()).toEqual([42, 819]);
      expect(await sql(`SELECT 1 FROM "users"`)).toHaveLength(2);
    });

    it('BASE-3 · deux e-mails qui ne diffèrent que par la casse comptent aussi', async () => {
      await addUser('a@test.fr');
      await behindFaultyIndex(['idx_users_email_lower'], () => addUser('A@test.fr'));

      expect(await refusal()).toMatch(/idx_users_email_lower : 1\b/);
    });

    it('BASE-3 · le comptage ignore l’index faussé, même si la base préfère les index', async () => {
      await addUser('double@test.fr');
      await behindFaultyIndex(await emailIndexes(), () => addUser('double@test.fr'));
      const runner = harness.dataSource.createQueryRunner();
      await runner.startTransaction();
      await runner.query(`SET LOCAL enable_seqscan = off`);

      const attempt = migration().up(runner);

      await expect(attempt).rejects.toThrow(/idx_users_email_lower : 1\b/);
      await runner.rollbackTransaction();
      await runner.release();
    });

    it('BASE-3 · valeurs vides, lignes hors condition et musées réunis ne comptent pas', async () => {
      await sql(`CREATE UNIQUE INDEX "essai_partiel" ON "users" (firstname) WHERE role = 'admin'`);
      try {
        await sql(
          `INSERT INTO "users" (email, password, role, firstname) VALUES ('a@test.fr', 'h', 'visitor', 'Ada'), ('b@test.fr', 'h', 'visitor', 'Ada')`,
        );
        await sql(`UPDATE "museums" SET wikidata_qid = 'Q42' WHERE id = 42`);
        await behindFaultyIndex([MUSEUM_SLUG_INDEX, 'UQ_museums_wikidata_qid'], () =>
          addMuseum(819, SLUG, { qid: 'Q42' }),
        );

        await play('up');

        expect(await museumIds()).toEqual([42]);
      } finally {
        await sql(`DROP INDEX "essai_partiel"`);
      }
    });
  });

  describe('BASE-4 · le retour arrière passe toujours', () => {
    it('BASE-4 · la ligne du musée l’emporte et l’index d’origine revient', async () => {
      await play('up');
      await addSheet(42, 'Musée du Louvre');
      await addSheet(null, 'Musée du Louvre', RECENT);
      await addSheet(null, 'Autre musée');

      await play('down');

      expect((await sheets()).map(({ museumId, name }) => ({ museumId, name }))).toEqual([
        { museumId: 42, name: 'Musée du Louvre' },
        { museumId: null, name: 'Autre musée' },
      ]);
      await expect(addSheet(null, 'Autre musée')).rejects.toMatchObject({ code: '23505' });
    });

    it('BASE-4 · un musée réuni ne redevient jamais double', async () => {
      await addTwin(819);

      await play('up');
      await play('down');

      expect(await museumIds()).toEqual([42]);
    });
  });
});
