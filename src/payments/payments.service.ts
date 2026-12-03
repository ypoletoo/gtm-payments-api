import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomUUID } from 'node:crypto';
import { DataSource, Repository } from 'typeorm';
import { JuntosSeFazClient } from '../integrations/juntos-se-faz/juntos-se-faz.client';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { ListPaymentsQueryDto } from './dto/list-payments-query.dto';
import { Payment } from './payment.entity';
import { canCapture } from './payment-method';
import { canTransition, PaymentStatus } from './payment-status';

@Injectable()
export class PaymentsService {
  constructor(
    @InjectRepository(Payment)
    private readonly payments: Repository<Payment>,
    private readonly gateway: JuntosSeFazClient,
    private readonly dataSource: DataSource,
  ) {}

  async create(
    dto: CreatePaymentDto,
    idempotencyKey?: string,
  ): Promise<Payment> {
    const resolvedIdempotencyKey =
      idempotencyKey ??
      createHash('sha256')
        .update(
          JSON.stringify({
            amountInCents: dto.amountInCents,
            method: dto.method,
            description: dto.description ?? null,
          }),
        )
        .digest('hex');

    if (
      resolvedIdempotencyKey.length < 8 ||
      resolvedIdempotencyKey.length > 128
    ) {
      throw new BadRequestException(
        'Idempotency-Key deve ter entre 8 e 128 caracteres',
      );
    }

    const existing = await this.payments.findOneBy({
      idempotencyKey: resolvedIdempotencyKey,
    });

    if (existing) {
      const hasSameContent =
        existing.amountInCents === dto.amountInCents &&
        existing.method === dto.method &&
        (existing.description ?? null) === (dto.description ?? null);

      if (!hasSameContent) {
        throw new ConflictException(
          'Idempotency-Key já utilizada com dados diferentes',
        );
      }

      if (existing.gatewayPaymentId) {
        return existing;
      }

      const gatewayPayment = await this.gateway.createPayment({
        reference: existing.id,
        amountInCents: dto.amountInCents,
        method: dto.method,
        description: dto.description,
      });

      existing.gatewayPaymentId = gatewayPayment.id;
      existing.status = gatewayPayment.status;
      existing.pixCode = gatewayPayment.pixCode ?? null;
      return this.payments.save(existing);
    }

    const id = randomUUID();
    let payment = this.payments.create({
      id,
      gatewayPaymentId: null,
      idempotencyKey: resolvedIdempotencyKey,
      amountInCents: dto.amountInCents,
      method: dto.method,
      description: dto.description ?? null,
      status: PaymentStatus.PENDING,
      pixCode: null,
      reason: null,
    });

    payment = await this.payments.save(payment);

    const gatewayPayment = await this.gateway.createPayment({
      reference: id,
      amountInCents: dto.amountInCents,
      method: dto.method,
      description: dto.description,
    });

    payment.gatewayPaymentId = gatewayPayment.id;
    payment.status = gatewayPayment.status;
    payment.pixCode = gatewayPayment.pixCode ?? null;
    return this.payments.save(payment);
  }

  async findAll({ status, page, limit }: ListPaymentsQueryDto) {
    const [payments, total] = await this.payments.findAndCount({
      where: status ? { status } : {},
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return { payments, total };
  }

  async findOne(id: string): Promise<Payment> {
    const payment = await this.payments.findOneBy({ id });

    if (!payment) {
      throw new NotFoundException('Pagamento não encontrado');
    }

    return payment;
  }

  approve(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.APPROVED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.approvePayment(gatewayPaymentId, operationReason),
    );
  }

  decline(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.DECLINED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.declinePayment(gatewayPaymentId, operationReason),
    );
  }

  cancel(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.CANCELLED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.cancelPayment(gatewayPaymentId, operationReason),
    );
  }

  capture(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.CAPTURED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.capturePayment(gatewayPaymentId, operationReason),
      (payment) => {
        if (!canCapture(payment.method)) {
          throw new ConflictException(
            'Esse pagamento não permite ser capturado',
          );
        }
      },
    );
  }

  refund(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.REFUNDED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.refundPayment(gatewayPaymentId, operationReason),
    );
  }

  expire(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.EXPIRED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.expirePayment(gatewayPaymentId, operationReason),
    );
  }

  retry(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.PENDING,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.retryPayment(gatewayPaymentId, operationReason),
    );
  }

  async confirm(id: string, reason?: string): Promise<Payment> {
    return this.changeStatus(
      id,
      PaymentStatus.CONFIRMED,
      reason,
      (gatewayPaymentId, operationReason) =>
        this.gateway.confirmPayment(gatewayPaymentId, operationReason),
    );
  }

  async reconcile(id: string): Promise<Payment> {
    const payment = await this.findOne(id);

    if (!payment.gatewayPaymentId) {
      throw new ConflictException(
        'Pagamento ainda não possui um identificador no gateway',
      );
    }

    const gatewayPayment = await this.gateway.getPayment(
      payment.gatewayPaymentId,
    );
    payment.status = gatewayPayment.status;
    payment.pixCode = gatewayPayment.pixCode ?? payment.pixCode;
    return this.payments.save(payment);
  }

  private async changeStatus(
    id: string,
    target: PaymentStatus,
    reason: string | undefined,
    notifyGateway: (
      gatewayPaymentId: string,
      operationReason?: string,
    ) => Promise<void>,
    validateOperation?: (payment: Payment) => void,
  ): Promise<Payment> {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Payment);
      const payment = await repository.findOne({
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!payment) {
        throw new NotFoundException('Pagamento não encontrado');
      }

      validateOperation?.(payment);

      if (!payment.gatewayPaymentId) {
        throw new ConflictException(
          'Pagamento ainda não possui um identificador no gateway',
        );
      }

      if (!canTransition(payment.status, target)) {
        throw new ConflictException(
          `Pagamento com status "${payment.status}" não pode ir para "${target}"`,
        );
      }

      await notifyGateway(payment.gatewayPaymentId, reason);

      payment.status = target;
      payment.reason = reason ?? null;
      return repository.save(payment);
    });
  }
}
