import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddGuestTrial1798726578699 implements MigrationInterface {
    name = 'AddGuestTrial1798726578699'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" ADD "guest_since" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "users" ADD "guest_questions" smallint NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "guest_questions"`);
        await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "guest_since"`);
    }

}
