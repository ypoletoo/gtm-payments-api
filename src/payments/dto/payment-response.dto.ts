import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Payment } from '../payment.entity';
import { PaymentMethod } from '../payment-method';
import { PaymentStatus } from '../payment-status';

export class PaymentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ description: 'Valor em centavos', example: 3990 })
  amountInCents: number;

  @ApiProperty({ enum: PaymentMethod })
  method: PaymentMethod;

  @ApiProperty({ enum: PaymentStatus })
  status: PaymentStatus;

  @ApiProperty({ type: String, nullable: true, example: 'Pedido teste' })
  description: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Código Pix copia e cola',
  })
  pixCode: string | null;

  @ApiPropertyOptional({
    type: String,
    nullable: true,
    description: 'Motivo da última operação',
  })
  reason: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;

  static from(payment: Payment): PaymentResponseDto {
    return Object.assign(new PaymentResponseDto(), {
      id: payment.id,
      amountInCents: payment.amountInCents,
      method: payment.method,
      status: payment.status,
      description: payment.description,
      pixCode: payment.pixCode,
      reason: payment.reason ?? null,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    });
  }
}

export class PaymentListResponseDto {
  @ApiProperty({ type: [PaymentResponseDto] })
  data: PaymentResponseDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;
}
