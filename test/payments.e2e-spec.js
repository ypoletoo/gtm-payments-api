'use strict';
Object.defineProperty(exports, '__esModule', { value: true });
const common_1 = require('@nestjs/common');
const testing_1 = require('@nestjs/testing');
const request = require('supertest');
const payments_controller_1 = require('../src/payments/payments.controller');
const payments_service_1 = require('../src/payments/payments.service');
const payment_method_1 = require('../src/payments/payment-method');
const payment_status_1 = require('../src/payments/payment-status');
describe('PaymentsController (e2e)', () => {
  let app;
  const service = {
    create: jest.fn().mockResolvedValue({
      id: '4b9b2e48-5f4d-4a62-a3c8-a9e9c8cf3f10',
      amountInCents: 3990,
      method: payment_method_1.PaymentMethod.PIX,
      status: payment_status_1.PaymentStatus.PENDING,
      description: 'Pedido teste',
      pixCode: '000201-test',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  };
  beforeAll(async () => {
    const moduleRef = await testing_1.Test.createTestingModule({
      controllers: [payments_controller_1.PaymentsController],
      providers: [
        { provide: payments_service_1.PaymentsService, useValue: service },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new common_1.ValidationPipe({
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
        expect(body.status).toBe(payment_status_1.PaymentStatus.PENDING);
      });
  });
});
//# sourceMappingURL=payments.e2e-spec.js.map
