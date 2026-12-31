import type { MigrationInterface, QueryRunner } from "typeorm";

export class CountVisitDays1798723149623 implements MigrationInterface {
    name = 'CountVisitDays1798723149623'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" RENAME COLUMN "sessions_month_start" TO "visit_day_started_at"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "visit_day_started_at"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "visit_day_started_at" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "visit_day_started_at"`);
        await queryRunner.query(`ALTER TABLE "users" ADD "visit_day_started_at" date`);
        await queryRunner.query(`ALTER TABLE "users" RENAME COLUMN "visit_day_started_at" TO "sessions_month_start"`);
    }

}
