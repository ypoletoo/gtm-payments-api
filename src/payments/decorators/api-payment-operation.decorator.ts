import { applyDecorators } from '@nestjs/common';
import {
  ApiBadGatewayResponse,
  ApiConflictResponse,
  ApiGatewayTimeoutResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
} from '@nestjs/swagger';

import { PaymentResponseDto } from '../dto/payment-response.dto';

export function ApiPaymentOperation(conflictDescription: string) {
  return applyDecorators(
    ApiOkResponse({ type: PaymentResponseDto }),
    ApiNotFoundResponse({ description: 'Pagamento não encontrado' }),
    ApiConflictResponse({ description: conflictDescription }),
    ApiBadGatewayResponse({
      description: 'Gateway indisponível ou rejeitou a requisição',
    }),
    ApiGatewayTimeoutResponse({
      description: 'Gateway não respondeu a tempo',
    }),
  );
}
