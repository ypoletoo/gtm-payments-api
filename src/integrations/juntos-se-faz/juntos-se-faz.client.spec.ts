import {
  BadGatewayException,
  GatewayTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaymentMethod } from '../../payments/payment-method';
import { PaymentStatus } from '../../payments/payment-status';
import { JuntosSeFazClient } from './juntos-se-faz.client';

describe('JuntosSeFazClient', () => {
  let client: JuntosSeFazClient;
  const originalFetch = global.fetch;

  beforeEach(() => {
    const config = {
      get: jest.fn((key: string) =>
        key === 'JUNTOS_SE_FAZ_BASE_URL'
          ? 'https://gateway.test'
          : 'test-token',
      ),
    } as unknown as ConfigService;

    client = new JuntosSeFazClient(config as any);
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('envia os dados normalizados ao criar um Pix', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'gateway-123',
          status: 'pending',
          pix_code: 'pix-code',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await client.createPayment({
      reference: 'local-123',
      amountInCents: 3990,
      method: PaymentMethod.PIX,
      description: 'Pedido teste',
    });

    expect(result).toEqual({
      id: 'gateway-123',
      status: PaymentStatus.PENDING,
      pixCode: 'pix-code',
    });

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('https://gateway.test/payments');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({
      amount: 39.9,
      currency: 'BRL',
      reference: 'local-123',
      method: PaymentMethod.PIX,
      description: 'Pedido teste',
    });
  });

  it('rejeita resposta de criação sem identificador', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ status: 'pending' }), { status: 200 }),
      );

    await expect(
      client.createPayment({
        reference: 'local-123',
        amountInCents: 100,
        method: PaymentMethod.PIX,
      }),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('rejeita resposta de criação com status desconhecido', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'gateway-123', status: 'unknown' }), {
        status: 200,
      }),
    );

    await expect(
      client.createPayment({
        reference: 'local-123',
        amountInCents: 100,
        method: PaymentMethod.PIX,
      }),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });

  it('retorna erro 504 quando a requisição excede o timeout', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(
        Object.assign(new Error('tempo esgotado'), { name: 'TimeoutError' }),
      );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      GatewayTimeoutException,
    );
  });

  it('retorna erro 502 para falha de rede', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down'));

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('converte resposta HTTP não autorizada em BadGatewayException', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'token inválido' }), {
        status: 401,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('tratamento de consulta aceita resposta vazia como inválida', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response('', { status: 200 }));

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('rejeita JSON inválido', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response('não-json', { status: 200 }));

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('interpreta resposta 204 como operação concluída', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));

    await expect(
      client.approvePayment('gateway-123', 'Compra revisada'),
    ).resolves.toBeUndefined();

    const [, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(JSON.parse(options.body)).toEqual({ reason: 'Compra revisada' });
  });

  it('consulta pagamento e converte pix_code', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 'gateway-123',
          status: 'approved',
          pix_code: 'pix-code',
        }),
        { status: 200 },
      ),
    );

    await expect(client.getPayment('gateway-123')).resolves.toEqual({
      id: 'gateway-123',
      status: PaymentStatus.APPROVED,
      pixCode: 'pix-code',
    });
  });

  it('rejeita resposta nula na consulta', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response('null', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it.each([
    ['approvePayment', 'approve', { reason: 'motivo' }],
    ['declinePayment', 'decline', { reason: 'motivo' }],
    ['cancelPayment', 'cancel', { reason: 'motivo' }],
    ['capturePayment', 'capture', { reason: 'motivo' }],
    ['refundPayment', 'refund', { reason: 'motivo' }],
    ['expirePayment', 'expire', { reason: 'motivo' }],
    ['retryPayment', 'retry', { reason: 'motivo' }],
    ['confirmPayment', 'confirm', { reason: 'motivo' }],
  ] as const)('chama o endpoint %s', async (method, action, payload) => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));

    await (client as any)[method]('gateway-123', 'motivo');

    const [url, options] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe(`https://gateway.test/payments/gateway-123/${action}`);
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual(payload);
  });

  it('rejeita respostas 4xx com BadGatewayException', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'erro do cliente' }), {
        status: 400,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'não autorizado' }), {
        status: 401,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'não encontrado' }), {
        status: 404,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });

  it('rejeita respostas 5xx com ServiceUnavailableException', async () => {
    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'erro do servidor' }), {
        status: 500,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'erro do servidor' }), {
        status: 502,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );

    global.fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'tempo esgotado' }), {
        status: 504,
      }),
    );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('converte resposta HTTP 503 em ServiceUnavailableException', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: 'fora do ar' }), { status: 503 }),
      );

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('trata erro HTTP 400 sem corpo JSON como rejeição do gateway', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue(new Response('', { status: 400 }));

    await expect(client.getPayment('gateway-123')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});
