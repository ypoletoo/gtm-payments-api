import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPaymentReason1764787200000 implements MigrationInterface {
  name = 'AddPaymentReason1764787200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "reason" character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payments" DROP COLUMN IF EXISTS "reason"`,
    );
  }
}
