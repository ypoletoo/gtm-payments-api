import {
  BadGatewayException,
  GatewayTimeoutException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EnvironmentVariables } from '../../config/environment-variables';
import { PaymentMethod } from '../../payments/payment-method';
import { PaymentStatus } from '../../payments/payment-status';

const REQUEST_TIMEOUT_MS = 10_000;

interface CreateGatewayPaymentInput {
  reference: string;
  amountInCents: number;
  method: PaymentMethod;
  description?: string;
}

interface GatewayPayment {
  id: string;
  status: PaymentStatus;
  pixCode?: string;
}

interface GatewayPaymentResponse {
  id: string;
  status: PaymentStatus;
  pix_code?: string;
}

@Injectable()
export class JuntosSeFazClient {
  private readonly logger = new Logger(JuntosSeFazClient.name);
  private readonly baseUrl: string;
  private readonly token: string;

  constructor(config: ConfigService<EnvironmentVariables, true>) {
    this.baseUrl = config.get('JUNTOS_SE_FAZ_BASE_URL', { infer: true });
    this.token = config.get('JUNTOS_SE_FAZ_TOKEN', { infer: true });
  }

  async createPayment(
    input: CreateGatewayPaymentInput,
  ): Promise<GatewayPayment> {
    const response = await this.post<GatewayPaymentResponse>('/payments', {
      amount: input.amountInCents / 100,
      currency: 'BRL',
      reference: input.reference,
      method: input.method,
      description: input.description,
    });

    if (
      !response ||
      typeof response.id !== 'string' ||
      !response.id ||
      !Object.values(PaymentStatus).includes(response.status)
    ) {
      throw new BadGatewayException(
        'O gateway respondeu sem dados válidos para o pagamento criado',
      );
    }

    return {
      id: response.id,
      status: response.status,
      pixCode: response.pix_code,
    };
  }

  async approvePayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/approve`,
      reason ? { reason } : {},
    );
  }

  async declinePayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/decline`,
      reason ? { reason } : {},
    );
  }

  async cancelPayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/cancel`,
      reason ? { reason } : {},
    );
  }

  async capturePayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/capture`,
      reason ? { reason } : {},
    );
  }

  async refundPayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/refund`,
      reason ? { reason } : {},
    );
  }

  async expirePayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/expire`,
      reason ? { reason } : {},
    );
  }

  async retryPayment(gatewayPaymentId: string, reason?: string): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/retry`,
      reason ? { reason } : {},
    );
  }

  async confirmPayment(
    gatewayPaymentId: string,
    reason?: string,
  ): Promise<void> {
    await this.post(
      `/payments/${gatewayPaymentId}/confirm`,
      reason ? { reason } : {},
    );
  }

  async getPayment(gatewayPaymentId: string): Promise<GatewayPayment> {
    const response = await this.get<GatewayPaymentResponse>(
      `/payments/${gatewayPaymentId}`,
    );

    if (
      !response ||
      typeof response.id !== 'string' ||
      !response.id ||
      !Object.values(PaymentStatus).includes(response.status)
    ) {
      throw new BadGatewayException(
        'O gateway respondeu sem dados válidos para o pagamento consultado',
      );
    }

    return {
      id: response.id,
      status: response.status,
      pixCode: response.pix_code,
    };
  }

  private async get<T>(path: string): Promise<T> {
    const body = await this.request<T>('GET', path);
    if (body === undefined) {
      throw new BadGatewayException(
        'O gateway respondeu sem dados válidos para a consulta',
      );
    }
    return body;
  }

  private async post<T>(path: string, payload: object): Promise<T | undefined> {
    return this.request<T>('POST', path, payload);
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    payload?: object,
  ): Promise<T | undefined> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: payload ? JSON.stringify(payload) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        this.logger.error(`${method} ${path} excedeu ${REQUEST_TIMEOUT_MS}ms`);
        throw new GatewayTimeoutException(
          'O gateway de pagamentos não respondeu a tempo',
        );
      }

      this.logger.error(`${method} ${path} falhou: ${error}`);
      throw new BadGatewayException(
        'Falha ao comunicar com o gateway de pagamentos',
      );
    }

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      this.logger.error(
        `${method} ${path} respondeu ${response.status} (${body?.error ?? 'sem corpo JSON'})`,
      );

      if (response.status >= 400 && response.status < 500) {
        throw new BadGatewayException(
          'O gateway de pagamentos rejeitou a requisição',
        );
      }

      throw new ServiceUnavailableException(
        'O gateway de pagamentos está temporariamente indisponível',
      );
    }

    if (response.status === 204) {
      return undefined;
    }

    const text = await response.text();
    if (!text) {
      return undefined;
    }

    try {
      const body = JSON.parse(text) as T;
      return body;
    } catch {
      throw new BadGatewayException('O gateway respondeu com JSON inválido');
    }
  }
}
