import type { MigrationInterface, QueryRunner } from 'typeorm';

interface TextIndex {
  name: string;
  table: string;
  isUnique: boolean;
  keys: string[];
  condition: string | null;
}

interface MuseumReference {
  table: string;
  column: string;
  type: string;
}

const INDEX_SCANS = ['enable_indexscan', 'enable_indexonlyscan', 'enable_bitmapscan'];

const MUSEUM_SHEETS = [
  {
    table: 'museum_enrichment',
    key: '"museumId", locale',
    only: '"museumId" IS NOT NULL',
    best: '"fetchedAt" DESC, id',
  },
  {
    table: 'museum_enrichment',
    key: 'name, locale',
    only: '"museumId" IS NULL',
    best: '"fetchedAt" DESC, id',
  },
];

const REBUILDABLE_ROWS = [
  {
    table: 'artwork_knowledge',
    key: 'title, artist, locale',
    only: 'artist IS NOT NULL',
    best: '"needsReview", "updatedAt" DESC, id',
  },
  {
    table: 'wikidata_kb_dump',
    key: 'search_term, language',
    only: 'true',
    best: 'updated_at DESC, id',
  },
  { table: 'art_keywords', key: 'keyword, locale', only: 'true', best: '"updatedAt" DESC, id' },
  { table: 'extracted_content', key: 'url', only: 'true', best: '"scrapedAt" DESC, id' },
];

const KEPT_MUSEUMS = 'SELECT min(id) AS id, slug FROM "museums" GROUP BY slug';

const keepBestRow = async (
  queryRunner: QueryRunner,
  { table, key, only, best }: (typeof REBUILDABLE_ROWS)[number],
): Promise<void> => {
  await queryRunner.query(
    `DELETE FROM "${table}" WHERE id IN (
       SELECT id FROM (
         SELECT id, row_number() OVER (PARTITION BY ${key} ORDER BY ${best}) AS rank
           FROM "${table}" WHERE ${only}
       ) ranked WHERE rank > 1
     )`,
  );
};

const readTextIndexes = async (queryRunner: QueryRunner): Promise<TextIndex[]> =>
  (await queryRunner.query(
    `SELECT c.relname AS name, t.relname AS "table", i.indisunique AS "isUnique",
            ARRAY(SELECT pg_get_indexdef(i.indexrelid, k, true) FROM generate_series(1, i.indnkeyatts) k) AS keys,
            pg_get_expr(i.indpred, i.indrelid) AS condition
       FROM pg_index i
       JOIN pg_class c ON c.oid = i.indexrelid
       JOIN pg_class t ON t.oid = i.indrelid
       JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND 'pg_catalog."default"'::regcollation = ANY(i.indcollation::oid[])
      ORDER BY c.relname`,
  )) as TextIndex[];

const countDuplicates = async (
  queryRunner: QueryRunner,
  { table, keys, condition }: TextIndex,
): Promise<number> => {
  const filters = [
    ...keys.map((key) => `(${key}) IS NOT NULL`),
    ...(condition ? [`(${condition})`] : []),
    ...(table === 'museums' ? [`id IN (SELECT id FROM (${KEPT_MUSEUMS}) kept)`] : []),
  ];
  const [{ extra }] = (await queryRunner.query(
    `SELECT COALESCE(sum(n - 1), 0)::int AS extra FROM (
       SELECT count(*) AS n FROM "${table}" WHERE ${filters.join(' AND ')} GROUP BY ${keys.join(', ')}
     ) grouped`,
  )) as [{ extra: number }];
  return extra;
};

const refuseUnrepairableDuplicates = async (
  queryRunner: QueryRunner,
  indexes: TextIndex[],
): Promise<void> => {
  const repaired = new Set([...MUSEUM_SHEETS, ...REBUILDABLE_ROWS].map(({ table }) => table));
  const found: string[] = [];
  for (const index of indexes) {
    if (!index.isUnique || repaired.has(index.table) || index.name === 'UQ_museums_slug') continue;
    const extra = await countDuplicates(queryRunner, index);
    if (extra > 0) found.push(`${index.name} : ${String(extra)}`);
  }
  if (found.length > 0) throw new Error(`Doublons à réunir avant la migration — ${found.join(', ')}`);
};

const readMuseumReferences = async (queryRunner: QueryRunner): Promise<MuseumReference[]> =>
  (await queryRunner.query(
    `SELECT format('%I', c.table_name) AS "table", format('%I', c.column_name) AS "column", c.data_type AS type
       FROM information_schema.columns c
       JOIN information_schema.tables t USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND t.table_type = 'BASE TABLE' AND c.column_name IN ('museum_id', 'museumId')
      ORDER BY 1`,
  )) as MuseumReference[];

const mergeMuseums = async (
  queryRunner: QueryRunner,
  references: MuseumReference[],
): Promise<void> => {
  const twins = (await queryRunner.query(
    `SELECT m.id AS twin, kept.id AS kept FROM "museums" m JOIN (${KEPT_MUSEUMS}) kept ON kept.slug = m.slug
      WHERE m.id <> kept.id ORDER BY m.id`,
  )) as { twin: number; kept: number }[];
  for (const { twin, kept } of twins) {
    for (const { table, column, type } of references) {
      await queryRunner.query(
        `UPDATE ${table} SET ${column} = CAST('${String(kept)}' AS ${type}) WHERE ${column} = CAST('${String(twin)}' AS ${type})`,
      );
    }
    await queryRunner.query(`DELETE FROM "museums" WHERE id = $1`, [twin]);
  }
};

export class RepairTextIndexes1798799581856 implements MigrationInterface {
  name = 'RepairTextIndexes1798799581856';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET enable_seqscan = on`);
    for (const scan of INDEX_SCANS) await queryRunner.query(`SET ${scan} = off`);

    const indexes = await readTextIndexes(queryRunner);
    const references = await readMuseumReferences(queryRunner);
    if (queryRunner.isTransactionActive) {
      const tables = new Set([
        '"museums"',
        ...indexes.map(({ table }) => `"${table}"`),
        ...references.map(({ table }) => table),
      ]);
      await queryRunner.query(`LOCK TABLE ${[...tables].join(', ')} IN ACCESS EXCLUSIVE MODE`);
    }

    await refuseUnrepairableDuplicates(queryRunner, indexes);
    await queryRunner.query(`DROP INDEX "IDX_museum_enrichment_name_locale"`);
    for (const rows of REBUILDABLE_ROWS) await keepBestRow(queryRunner, rows);
    await mergeMuseums(queryRunner, references);
    for (const rows of MUSEUM_SHEETS) await keepBestRow(queryRunner, rows);
    for (const { name } of await readTextIndexes(queryRunner)) {
      await queryRunner.query(`REINDEX INDEX "${name}"`);
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_museum_enrichment_museum_locale" ON "museum_enrichment" ("museumId", "locale") WHERE "museumId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_museum_enrichment_web_name_locale" ON "museum_enrichment" ("name", "locale") WHERE "museumId" IS NULL`,
    );

    for (const scan of ['enable_seqscan', ...INDEX_SCANS]) await queryRunner.query(`RESET ${scan}`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_museum_enrichment_web_name_locale"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_museum_enrichment_museum_locale"`);
    await keepBestRow(queryRunner, {
      table: 'museum_enrichment',
      key: 'name, locale',
      only: 'true',
      best: '("museumId" IS NULL), "fetchedAt" DESC, id',
    });
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_museum_enrichment_name_locale" ON "museum_enrichment" ("name", "locale")`,
    );
  }
}
