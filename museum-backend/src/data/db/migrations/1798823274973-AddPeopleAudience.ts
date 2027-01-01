import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPeopleAudience1798823274973 implements MigrationInterface {
  name = 'AddPeopleAudience1798823274973';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "known_networks" ("id" SERIAL NOT NULL, "network" cidr NOT NULL, "name" character varying(80) NOT NULL, "audience" character varying(16) NOT NULL, "source" character varying(16) NOT NULL, "retired_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_known_networks_source" CHECK ("source" IN ('entered','delivered','github')), CONSTRAINT "CHK_known_networks_audience" CHECK ("audience" IN ('visitor','team','store_tester','automated','to_confirm')), CONSTRAINT "PK_e0d117be22a8220a8b518a20d01" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_known_networks_github" ON "known_networks" ("network") WHERE "source" = 'github'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_known_networks_entered" ON "known_networks" ("network") WHERE "source" <> 'github'`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_known_networks_range" ON "known_networks" USING gist ("network" inet_ops)`,
    );
    await queryRunner.query(
      `INSERT INTO "known_networks" ("network", "name", "audience", "source") VALUES
         ('139.178.128.0/17', 'Apple', 'store_tester', 'delivered'),
         ('66.249.84.0/24', 'relais Google', 'to_confirm', 'delivered'),
         ('66.249.88.0/24', 'relais Google', 'to_confirm', 'delivered'),
         ('74.125.212.0/24', 'relais Google', 'to_confirm', 'delivered')`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "audience_choice" character varying(16)`);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "CHK_users_audience_choice" CHECK ("audience_choice" IN ('visitor','team','store_tester','automated'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "CHK_users_audience_choice"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "audience_choice"`);
    await queryRunner.query(`DROP TABLE "known_networks"`);
  }
}
