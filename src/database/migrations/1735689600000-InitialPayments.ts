import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialPayments1735689600000 implements MigrationInterface {
  name = 'InitialPayments1735689600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DO $$ BEGIN
      CREATE TYPE "payment_method_enum" AS ENUM ('pix', 'credit_card');
    EXCEPTION WHEN duplicate_object THEN null; END $$`);
    await queryRunner.query(`DO $$ BEGIN
      CREATE TYPE "payment_status_enum" AS ENUM ('pending','approved','declined','failed','cancelled','refunded','expired','captured','confirmed');
    EXCEPTION WHEN duplicate_object THEN null; END $$`);

    await queryRunner.query(`CREATE TABLE IF NOT EXISTS "payments" (
      "id" uuid NOT NULL,
      "amountInCents" integer NOT NULL,
      "method" "payment_method_enum" NOT NULL,
      "status" "payment_status_enum" NOT NULL,
      "description" character varying,
      "pixCode" text,
      "createdAt" TIMESTAMP NOT NULL DEFAULT now(),
      "updatedAt" TIMESTAMP NOT NULL DEFAULT now(),
      "gatewayPaymentId" character varying,
      "idempotencyKey" character varying,
      CONSTRAINT "PK_payments" PRIMARY KEY ("id")
    )`);

    await queryRunner.query(`DO $$ BEGIN
      ALTER TABLE "payments" ADD CONSTRAINT "UQ_payments_gatewayPaymentId" UNIQUE ("gatewayPaymentId");
    EXCEPTION WHEN duplicate_table THEN null; WHEN duplicate_object THEN null; END $$`);
    await queryRunner.query(`DO $$ BEGIN
      ALTER TABLE "payments" ADD CONSTRAINT "UQ_payments_idempotencyKey" UNIQUE ("idempotencyKey");
    EXCEPTION WHEN duplicate_table THEN null; WHEN duplicate_object THEN null; END $$`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "payments"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_status_enum"`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_method_enum"`);
  }
}
