import type { MigrationInterface, QueryRunner } from "typeorm";

export class RememberReadWebPages1798823543175 implements MigrationInterface {
    name = 'RememberReadWebPages1798823543175'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "museum_enrichment" DROP CONSTRAINT "FK_77de702b8a47af6a79f24edb2c2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_museum_enrichment_web_name_locale"`);
        await queryRunner.query(`CREATE TABLE "web_page" ("url" character varying(2048) NOT NULL, "aliases" text array NOT NULL DEFAULT '{}', "readAt" TIMESTAMP WITH TIME ZONE, "attemptedAt" TIMESTAMP WITH TIME ZONE NOT NULL, "artwork" jsonb, "museum" jsonb, CONSTRAINT "PK_0afece0bd9897e25f8ecc47d5fb" PRIMARY KEY ("url"))`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "sourceUrls"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "confidence"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "needsReview"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "technique"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "description"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "historicalContext"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "dimensions"`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" DROP COLUMN "currentLocation"`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" DROP COLUMN "sourceUrls"`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" DROP COLUMN "confidence"`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" DROP COLUMN "needsReview"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_museum_enrichment_museum_locale"`);
        await queryRunner.query(`DELETE FROM "museum_enrichment" WHERE "museumId" IS NULL`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ALTER COLUMN "museumId" SET NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_museum_enrichment_museum_locale" ON "museum_enrichment" ("museumId", "locale") `);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ADD CONSTRAINT "FK_77de702b8a47af6a79f24edb2c2" FOREIGN KEY ("museumId") REFERENCES "museums"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`DROP TABLE "extracted_content"`);
        await queryRunner.query(`DROP TYPE "public"."extracted_content_status_enum"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."extracted_content_status_enum" AS ENUM('scraped', 'classified', 'failed', 'low_confidence')`);
        await queryRunner.query(`CREATE TABLE "extracted_content" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "url" character varying(2048) NOT NULL, "title" character varying(500) NOT NULL, "textContent" text NOT NULL, "scrapedAt" TIMESTAMP NOT NULL DEFAULT now(), "contentHash" character varying(64) NOT NULL, "status" "public"."extracted_content_status_enum" NOT NULL DEFAULT 'scraped', CONSTRAINT "PK_extracted_content" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_d187a3fe728bea63c3fc947824" ON "extracted_content" ("url")`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" DROP CONSTRAINT "FK_77de702b8a47af6a79f24edb2c2"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_museum_enrichment_museum_locale"`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ALTER COLUMN "museumId" DROP NOT NULL`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_museum_enrichment_museum_locale" ON "museum_enrichment" ("museumId", "locale") WHERE ("museumId" IS NOT NULL)`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ADD "needsReview" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ADD "confidence" double precision NOT NULL DEFAULT 0.8`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ALTER COLUMN "confidence" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ADD "sourceUrls" jsonb NOT NULL DEFAULT '[]'`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "currentLocation" character varying(300)`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "dimensions" character varying(100)`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "historicalContext" text`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "description" text NOT NULL DEFAULT ''`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ALTER COLUMN "description" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "technique" character varying(200)`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "needsReview" boolean NOT NULL DEFAULT false`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "confidence" double precision NOT NULL DEFAULT 0.8`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ALTER COLUMN "confidence" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "artwork_knowledge" ADD "sourceUrls" jsonb NOT NULL DEFAULT '[]'`);
        await queryRunner.query(`DROP TABLE "web_page"`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_museum_enrichment_web_name_locale" ON "museum_enrichment" ("name", "locale") WHERE ("museumId" IS NULL)`);
        await queryRunner.query(`ALTER TABLE "museum_enrichment" ADD CONSTRAINT "FK_77de702b8a47af6a79f24edb2c2" FOREIGN KEY ("museumId") REFERENCES "museums"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

}
