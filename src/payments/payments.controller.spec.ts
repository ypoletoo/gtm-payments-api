import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { Payment } from './payment.entity';
import { PaymentMethod } from './payment-method';
import { PaymentStatus } from './payment-status';

const payment = (): Payment =>
  Object.assign(new Payment(), {
    id: '4b9b2e48-5f4d-4a62-a3c8-a9e9c8cf3f10',
    gatewayPaymentId: 'gateway-123',
    amountInCents: 3990,
    method: PaymentMethod.PIX,
    status: PaymentStatus.PENDING,
    description: 'Pedido teste',
    pixCode: 'pix-code',
    reason: null,
    createdAt: new Date('2026-12-03T12:00:00.000Z'),
    updatedAt: new Date('2026-12-03T12:00:00.000Z'),
  });

describe('PaymentsController', () => {
  let service: jest.Mocked<PaymentsService>;
  let controller: PaymentsController;

  beforeEach(() => {
    service = {
      create: jest.fn(),
      findAll: jest.fn(),
      findOne: jest.fn(),
      approve: jest.fn(),
      decline: jest.fn(),
      cancel: jest.fn(),
      capture: jest.fn(),
      refund: jest.fn(),
      expire: jest.fn(),
      retry: jest.fn(),
      confirm: jest.fn(),
      reconcile: jest.fn(),
    } as unknown as jest.Mocked<PaymentsService>;

    controller = new PaymentsController(service);
  });

  it('cria um pagamento e repassa a chave de idempotência', async () => {
    const dto = { amountInCents: 3990, method: PaymentMethod.PIX };
    service.create.mockResolvedValue(payment());

    const result = await controller.create(dto as any, 'pedido-teste');

    expect(service.create).toHaveBeenCalledWith(dto, 'pedido-teste');
    expect(result.id).toBe(payment().id);
  });

  it('lista pagamentos com paginação', async () => {
    service.findAll.mockResolvedValue({ payments: [payment()], total: 1 });

    const result = await controller.findAll({ page: 2, limit: 10 } as any);

    expect(result).toEqual({
      data: expect.any(Array),
      total: 1,
      page: 2,
      limit: 10,
    });
  });

  it('consulta um pagamento pelo id', async () => {
    service.findOne.mockResolvedValue(payment());

    const result = await controller.findOne(payment().id);

    expect(service.findOne).toHaveBeenCalledWith(payment().id);
    expect(result.status).toBe(PaymentStatus.PENDING);
  });

  it.each([
    ['approve', 'approve'],
    ['decline', 'decline'],
    ['cancel', 'cancel'],
    ['capture', 'capture'],
    ['refund', 'refund'],
    ['expire', 'expire'],
    ['retry', 'retry'],
    ['confirm', 'confirm'],
    ['reconcile', 'reconcile'],
  ] as const)('encaminha a operação %s', async (method, serviceMethod) => {
    (service as any)[serviceMethod].mockResolvedValue(payment());

    const result = await (controller as any)[method](
      payment().id,
      method === 'reconcile' ? undefined : { reason: 'motivo' },
    );

    expect((service as any)[serviceMethod]).toHaveBeenCalled();
    expect(result.id).toBe(payment().id);
  });
});
