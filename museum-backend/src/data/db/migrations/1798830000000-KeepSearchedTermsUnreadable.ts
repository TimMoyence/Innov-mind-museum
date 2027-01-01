import type { MigrationInterface, QueryRunner } from 'typeorm';

export class KeepSearchedTermsUnreadable1798830000000 implements MigrationInterface {
  name = 'KeepSearchedTermsUnreadable1798830000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "wikidata_kb_dump" SET "search_term" = encode(sha256(convert_to("search_term", 'UTF8')), 'hex') WHERE "search_term" !~ '^[0-9a-f]{64}$'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "wikidata_kb_dump" WHERE "search_term" ~ '^[0-9a-f]{64}$'`,
    );
  }
}
