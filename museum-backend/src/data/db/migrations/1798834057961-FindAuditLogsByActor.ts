import type { MigrationInterface, QueryRunner } from "typeorm";

export class FindAuditLogsByActor1798834057961 implements MigrationInterface {
    name = 'FindAuditLogsByActor1798834057961'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE INDEX "IDX_audit_logs_actor_time" ON "audit_logs" ("actor_id", "created_at") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_actor_time"`);
    }

}
