import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { JuntosSeFazClient } from '../integrations/juntos-se-faz/juntos-se-faz.client';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { Payment } from './payment.entity';
import { PaymentMethod } from './payment-method';
import { PaymentStatus } from './payment-status';
import { PaymentsService } from './payments.service';

const payment = (overrides: Partial<Payment> = {}): Payment =>
  Object.assign(new Payment(), {
    id: '4b9b2e48-5f4d-4a62-a3c8-a9e9c8cf3f10',
    gatewayPaymentId: 'gateway-123',
    idempotencyKey: 'pedido-teste',
    amountInCents: 3990,
    method: PaymentMethod.PIX,
    status: PaymentStatus.PENDING,
    description: 'Pedido teste',
    pixCode: null,
    reason: null,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
    updatedAt: new Date('2026-12-03T12:00:00.000Z'),
    ...overrides,
  });

describe('PaymentsService', () => {
  let repository: jest.Mocked<Repository<Payment>>;
  let gateway: jest.Mocked<JuntosSeFazClient>;
  let dataSource: jest.Mocked<DataSource>;
  let service: PaymentsService;

  beforeEach(() => {
    repository = {
      findOneBy: jest.fn(),
      findAndCount: jest.fn(),
      create: jest.fn(),
      save: jest.fn(),
    } as unknown as jest.Mocked<Repository<Payment>>;

    gateway = {
      createPayment: jest.fn(),
      approvePayment: jest.fn(),
      declinePayment: jest.fn(),
      cancelPayment: jest.fn(),
      capturePayment: jest.fn(),
      refundPayment: jest.fn(),
      expirePayment: jest.fn(),
      retryPayment: jest.fn(),
      confirmPayment: jest.fn(),
      getPayment: jest.fn(),
    } as unknown as jest.Mocked<JuntosSeFazClient>;

    dataSource = {
      transaction: jest.fn(),
    } as unknown as jest.Mocked<DataSource>;

    service = new PaymentsService(repository, gateway, dataSource);
  });

  describe('create', () => {
    const dto: CreatePaymentDto = {
      amountInCents: 3990,
      method: PaymentMethod.PIX,
      description: 'Pedido teste',
    };

    it('rejeita chave menor que oito caracteres', async () => {
      await expect(service.create(dto, 'short')).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('rejeita chave maior que cento e vinte oito caracteres', async () => {
      await expect(service.create(dto, 'x'.repeat(129))).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });

    it('retorna o pagamento existente para requisição idempotente válida', async () => {
      const existing = payment();
      repository.findOneBy.mockResolvedValue(existing);

      await expect(service.create(dto, 'pedido-teste')).resolves.toBe(existing);
      expect(gateway.createPayment).not.toHaveBeenCalled();
    });

    it('impede reutilizar uma chave com dados diferentes', async () => {
      repository.findOneBy.mockResolvedValue(payment({ amountInCents: 1000 }));

      await expect(service.create(dto, 'pedido-teste')).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('gera uma chave determinística quando o cabeçalho não é informado', async () => {
      repository.findOneBy.mockResolvedValue(null);
      const created = payment({ idempotencyKey: null });
      repository.create.mockReturnValue(created);
      repository.save.mockResolvedValue(created);
      gateway.createPayment.mockResolvedValue({
        id: 'gateway-123',
        status: PaymentStatus.PENDING,
        pixCode: 'pix-test',
      });

      await service.create(dto);

      expect(repository.findOneBy).toHaveBeenCalledWith({
        idempotencyKey: expect.stringMatching(/^[a-f0-9]{64}$/),
      });
    });

    it('salva o identificador e o estado devolvidos pelo gateway', async () => {
      repository.findOneBy.mockResolvedValue(null);
      const created = payment({ gatewayPaymentId: null, pixCode: null });
      repository.create.mockReturnValue(created);
      repository.save.mockResolvedValue(created);
      gateway.createPayment.mockResolvedValue({
        id: 'gateway-456',
        status: PaymentStatus.APPROVED,
        pixCode: 'pix-code',
      });

      const result = await service.create(dto, 'pedido-teste');

      expect(result.gatewayPaymentId).toBe('gateway-456');
      expect(result.status).toBe(PaymentStatus.APPROVED);
      expect(result.pixCode).toBe('pix-code');
    });

    it('sincroniza uma criação idempotente que ainda não tem identificador no gateway', async () => {
      const existing = payment({ gatewayPaymentId: null, pixCode: null });
      repository.findOneBy.mockResolvedValue(existing);
      repository.save.mockResolvedValue(existing);
      gateway.createPayment.mockResolvedValue({
        id: 'gateway-novo',
        status: PaymentStatus.PENDING,
        pixCode: 'pix-novo',
      });

      const result = await service.create(
        {
          amountInCents: 3990,
          method: PaymentMethod.PIX,
          description: 'Pedido teste',
        },
        'pedido-teste',
      );

      expect(gateway.createPayment).toHaveBeenCalledWith({
        reference: existing.id,
        amountInCents: 3990,
        method: PaymentMethod.PIX,
        description: 'Pedido teste',
      });
      expect(result.gatewayPaymentId).toBe('gateway-novo');
      expect(result.pixCode).toBe('pix-novo');
    });
  });

  describe('consultas', () => {
    it('lista pagamentos aplicando status, paginação e ordenação', async () => {
      repository.findAndCount.mockResolvedValue([[payment()], 1]);

      const result = await service.findAll({
        status: PaymentStatus.PENDING,
        page: 2,
        limit: 10,
      });

      expect(repository.findAndCount).toHaveBeenCalledWith({
        where: { status: PaymentStatus.PENDING },
        order: { createdAt: 'DESC' },
        skip: 10,
        take: 10,
      });
      expect(result).toEqual({ payments: [payment()], total: 1 });
    });

    it('retorna todos os pagamentos quando status não é informado', async () => {
      repository.findAndCount.mockResolvedValue([[], 0]);

      await service.findAll({ page: 1, limit: 20 });

      expect(repository.findAndCount).toHaveBeenCalledWith(
        expect.objectContaining({ where: {} }),
      );
    });

    it('lança NotFoundException quando o pagamento não existe', async () => {
      repository.findOneBy.mockResolvedValue(null);

      await expect(service.findOne('missing-id')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('retorna o pagamento encontrado', async () => {
      const found = payment();
      repository.findOneBy.mockResolvedValue(found);

      await expect(service.findOne(found.id)).resolves.toBe(found);
    });
  });

  describe('operações de status', () => {
    const transactionRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };

    beforeEach(() => {
      dataSource.transaction.mockImplementation(async (callback: any) =>
        callback({ getRepository: () => transactionRepository }),
      );
      transactionRepository.save.mockImplementation(async (value) => value);
    });

    it('não altera pagamento inexistente', async () => {
      transactionRepository.findOne.mockResolvedValue(null);

      await expect(service.approve(payment().id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('exige identificador do gateway', async () => {
      transactionRepository.findOne.mockResolvedValue(
        payment({ gatewayPaymentId: null }),
      );

      await expect(service.approve(payment().id)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('nega transição que não está prevista', async () => {
      transactionRepository.findOne.mockResolvedValue(
        payment({ status: PaymentStatus.CANCELLED }),
      );

      await expect(service.approve(payment().id)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('aprova pagamento pendente e registra o motivo', async () => {
      const found = payment();
      transactionRepository.findOne.mockResolvedValue(found);

      await service.approve(found.id, 'Compra revisada');

      expect(gateway.approvePayment).toHaveBeenCalledWith(
        'gateway-123',
        'Compra revisada',
      );
      expect(found.status).toBe(PaymentStatus.APPROVED);
      expect(found.reason).toBe('Compra revisada');
    });

    it('bloqueia captura de Pix', async () => {
      transactionRepository.findOne.mockResolvedValue(
        payment({ status: PaymentStatus.APPROVED, method: PaymentMethod.PIX }),
      );

      await expect(service.capture(payment().id)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('permite captura de cartão aprovado', async () => {
      const found = payment({
        status: PaymentStatus.APPROVED,
        method: PaymentMethod.CREDIT_CARD,
      });
      transactionRepository.findOne.mockResolvedValue(found);

      await service.capture(found.id);

      expect(gateway.capturePayment).toHaveBeenCalledWith(
        'gateway-123',
        undefined,
      );
      expect(found.status).toBe(PaymentStatus.CAPTURED);
    });

    it('executa todas as operações de alteração disponíveis', async () => {
      const operations = [
        ['decline', gateway.declinePayment, PaymentStatus.DECLINED],
        ['cancel', gateway.cancelPayment, PaymentStatus.CANCELLED],
        ['refund', gateway.refundPayment, PaymentStatus.REFUNDED],
        ['expire', gateway.expirePayment, PaymentStatus.EXPIRED],
        ['retry', gateway.retryPayment, PaymentStatus.PENDING],
        ['confirm', gateway.confirmPayment, PaymentStatus.CONFIRMED],
      ] as const;

      for (const [name, call, status] of operations) {
        const found = payment({
          status:
            name === 'refund'
              ? PaymentStatus.APPROVED
              : name === 'retry'
                ? PaymentStatus.FAILED
                : PaymentStatus.PENDING,
        });
        transactionRepository.findOne.mockResolvedValue(found);

        await (service as any)[name](found.id, 'motivo');

        expect(call).toHaveBeenCalledWith('gateway-123', 'motivo');
        expect(found.status).toBe(status);
      }
    });
  });

  describe('reconcile', () => {
    it('rejeita pagamento sem identificador no gateway', async () => {
      repository.findOneBy.mockResolvedValue(
        payment({ gatewayPaymentId: null }),
      );

      await expect(service.reconcile(payment().id)).rejects.toBeInstanceOf(
        ConflictException,
      );
    });

    it('sincroniza status e Pix a partir do gateway', async () => {
      const found = payment({ pixCode: null });
      repository.findOneBy.mockResolvedValue(found);
      gateway.getPayment.mockResolvedValue({
        id: 'gateway-123',
        status: PaymentStatus.APPROVED,
        pixCode: 'novo-pix',
      });
      repository.save.mockResolvedValue(found);

      const result = await service.reconcile(found.id);

      expect(gateway.getPayment).toHaveBeenCalledWith('gateway-123');
      expect(result.status).toBe(PaymentStatus.APPROVED);
      expect(result.pixCode).toBe('novo-pix');
    });

    it('preserva Pix local quando o gateway não devolve um novo código', async () => {
      const found = payment({ pixCode: 'pix-antigo' });
      repository.findOneBy.mockResolvedValue(found);
      gateway.getPayment.mockResolvedValue({
        id: 'gateway-123',
        status: PaymentStatus.APPROVED,
      });
      repository.save.mockResolvedValue(found);

      const result = await service.reconcile(found.id);

      expect(result.pixCode).toBe('pix-antigo');
    });
  });
});
