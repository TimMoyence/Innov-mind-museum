import type { MigrationInterface, QueryRunner } from "typeorm";

export class ArchiveChatSession1798626465219 implements MigrationInterface {
    name = 'ArchiveChatSession1798626465219'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "chat_sessions" ADD "archived_at" TIMESTAMP WITH TIME ZONE`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "chat_sessions" DROP COLUMN "archived_at"`);
    }

}
