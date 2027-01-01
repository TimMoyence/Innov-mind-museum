import type { MigrationInterface, QueryRunner } from "typeorm";

export class NameReadWebPages1798826046141 implements MigrationInterface {
    name = 'NameReadWebPages1798826046141'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "web_page" ADD "artworkNames" text array NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "web_page" ADD "artistNames" text array NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`ALTER TABLE "web_page" ADD "museumNames" text array NOT NULL DEFAULT '{}'`);
        await queryRunner.query(`CREATE INDEX "IDX_web_page_names" ON "web_page" USING GIN ("artworkNames", "museumNames")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_web_page_names"`);
        await queryRunner.query(`ALTER TABLE "web_page" DROP COLUMN "museumNames"`);
        await queryRunner.query(`ALTER TABLE "web_page" DROP COLUMN "artistNames"`);
        await queryRunner.query(`ALTER TABLE "web_page" DROP COLUMN "artworkNames"`);
    }

}
