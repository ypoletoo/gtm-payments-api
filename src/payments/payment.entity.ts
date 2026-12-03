import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PaymentMethod } from './payment-method';
import { PaymentStatus } from './payment-status';

@Entity('payments')
export class Payment {
  @PrimaryColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', unique: true, nullable: true })
  gatewayPaymentId!: string | null;

  @Column('integer')
  amountInCents!: number;

  @Column({ type: 'enum', enum: PaymentMethod })
  method!: PaymentMethod;

  @Column({ type: 'enum', enum: PaymentStatus })
  status!: PaymentStatus;

  @Column({ type: 'varchar', nullable: true })
  description!: string | null;

  @Column({ type: 'text', nullable: true })
  pixCode!: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reason!: string | null;

  @Column({ type: 'varchar', unique: true, nullable: true })
  idempotencyKey!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
