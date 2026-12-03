import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { PaymentsController } from '../src/payments/payments.controller';
import { PaymentsService } from '../src/payments/payments.service';
import { PaymentMethod } from '../src/payments/payment-method';
import { PaymentStatus } from '../src/payments/payment-status';

describe('PaymentsController (e2e)', () => {
  let app: INestApplication;

  const payment = {
    id: '4b9b2e48-5f4d-4a62-a3c8-a9e9c8cf3f10',
    gatewayPaymentId: 'gateway-123',
    amountInCents: 3990,
    method: PaymentMethod.PIX,
    status: PaymentStatus.PENDING,
    description: 'Pedido teste',
    pixCode: '000201-test',
    reason: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const service = {
    create: jest.fn().mockResolvedValue(payment),
    findAll: jest.fn().mockResolvedValue({ payments: [payment], total: 1 }),
    findOne: jest.fn().mockResolvedValue(payment),
    approve: jest.fn().mockResolvedValue(payment),
    decline: jest.fn().mockResolvedValue(payment),
    cancel: jest.fn().mockResolvedValue(payment),
    capture: jest.fn().mockResolvedValue(payment),
    refund: jest.fn().mockResolvedValue(payment),
    expire: jest.fn().mockResolvedValue(payment),
    retry: jest.fn().mockResolvedValue(payment),
    confirm: jest.fn().mockResolvedValue(payment),
    reconcile: jest.fn().mockResolvedValue(payment),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PaymentsController],
      providers: [{ provide: PaymentsService, useValue: service }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('valida o corpo ao criar pagamento', async () => {
    await request(app.getHttpServer())
      .post('/payments')
      .send({ amountInCents: 0, method: 'invalid' })
      .expect(400);
  });

  it('aceita criação válida', async () => {
    await request(app.getHttpServer())
      .post('/payments')
      .set('Idempotency-Key', 'pedido-teste')
      .send({ amountInCents: 3990, method: 'pix', description: 'Pedido teste' })
      .expect(201)
      .expect(({ body }) => {
        expect(body.status).toBe(PaymentStatus.PENDING);
      });

    expect(service.create).toHaveBeenCalledWith(
      expect.objectContaining({
        amountInCents: 3990,
        method: 'pix',
        description: 'Pedido teste',
      }),
      'pedido-teste',
    );
  });

  it('lista pagamentos com os parâmetros padrão', async () => {
    await request(app.getHttpServer())
      .get('/payments')
      .expect(200)
      .expect(({ body }) => {
        expect(body.total).toBe(1);
        expect(body.page).toBe(1);
        expect(body.limit).toBe(20);
        expect(body.data[0].id).toBe(payment.id);
      });

    expect(service.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 20 }),
    );
  });

  it('lista pagamentos com status e paginação', async () => {
    await request(app.getHttpServer())
      .get('/payments?status=pending&page=2&limit=10')
      .expect(200)
      .expect(({ body }) => {
        expect(body.total).toBe(1);
        expect(body.page).toBe(2);
        expect(body.limit).toBe(10);
        expect(body.data[0].id).toBe(payment.id);
      });

    expect(service.findAll).toHaveBeenCalledWith(
      expect.objectContaining({
        status: PaymentStatus.PENDING,
        page: 2,
        limit: 10,
      }),
    );
  });

  it('consulta um pagamento por id', async () => {
    await request(app.getHttpServer())
      .get(`/payments/${payment.id}`)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toEqual(expect.objectContaining({ id: payment.id }));
      });

    expect(service.findOne).toHaveBeenCalledWith(payment.id);
  });

  it('retorna 400 ao consultar um pagamento com UUID inválido', async () => {
    await request(app.getHttpServer())
      .get('/payments/invalid-uuid')
      .expect(400);
  });

  it.each([
    ['approve', 'approved'],
    ['decline', 'declined'],
    ['cancel', 'cancelled'],
    ['capture', 'captured'],
    ['refund', 'refunded'],
    ['expire', 'expired'],
    ['retry', 'pending'],
    ['confirm', 'confirmed'],
  ] as const)('executa a operação POST /%s', async (operation, status) => {
    const operationPayment = { ...payment, status };
    service[operation].mockResolvedValueOnce(operationPayment);

    await request(app.getHttpServer())
      .post(`/payments/${payment.id}/${operation}`)
      .send({ reason: 'Motivo da operação' })
      .expect(200)
      .expect(({ body }) => {
        expect(body.status).toBe(status);
        expect(body.reason).toBeNull();
      });

    expect(service[operation]).toHaveBeenCalledWith(
      payment.id,
      'Motivo da operação',
    );
  });

  it('reconcilia um pagamento por POST', async () => {
    await request(app.getHttpServer())
      .post(`/payments/${payment.id}/reconcile`)
      .expect(200)
      .expect(({ body }) => {
        expect(body.id).toBe(payment.id);
      });

    expect(service.reconcile).toHaveBeenCalledWith(payment.id);
  });
});
