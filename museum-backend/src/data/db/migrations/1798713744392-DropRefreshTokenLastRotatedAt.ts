import type { MigrationInterface, QueryRunner } from "typeorm";

export class DropRefreshTokenLastRotatedAt1798713744392 implements MigrationInterface {
    name = 'DropRefreshTokenLastRotatedAt1798713744392'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "auth_refresh_tokens" DROP COLUMN "last_rotated_at"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "auth_refresh_tokens" ADD "last_rotated_at" TIMESTAMP`);
    }

}
