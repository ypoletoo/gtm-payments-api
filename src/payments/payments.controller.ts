import { ApiPaymentOperation } from './decorators/api-payment-operation.decorator';
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';

import {
  ApiBadGatewayResponse,
  ApiBadRequestResponse,
  ApiBody,
  ApiCreatedResponse,
  ApiGatewayTimeoutResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CreatePaymentDto } from './dto/create-payment.dto';
import { ListPaymentsQueryDto } from './dto/list-payments-query.dto';
import {
  PaymentListResponseDto,
  PaymentResponseDto,
} from './dto/payment-response.dto';
import { PaymentOperationDto } from './dto/payment-operation.dto';

import { PaymentsService } from './payments.service';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @ApiOperation({ summary: 'Cria um pagamento no gateway e o registra' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Chave opcional com 8 a 128 caracteres para impedir criação duplicada',
  })
  @ApiCreatedResponse({ type: PaymentResponseDto })
  @ApiBadRequestResponse({ description: 'Dados inválidos' })
  @ApiBadGatewayResponse({
    description: 'Gateway indisponível ou rejeitou a requisição',
  })
  @ApiGatewayTimeoutResponse({ description: 'Gateway não respondeu a tempo' })
  async create(
    @Body() dto: CreatePaymentDto,
    @Headers('Idempotency-Key') idempotencyKey?: string,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.create(dto, idempotencyKey),
    );
  }

  @Get()
  @ApiOperation({
    summary: 'Lista pagamentos, com filtro por status e paginação',
  })
  @ApiOkResponse({ type: PaymentListResponseDto })
  @ApiBadRequestResponse({ description: 'Parâmetros de consulta inválidos' })
  async findAll(
    @Query() query: ListPaymentsQueryDto,
  ): Promise<PaymentListResponseDto> {
    const { payments, total } = await this.paymentsService.findAll(query);

    return {
      data: payments.map(PaymentResponseDto.from),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Consulta um pagamento' })
  @ApiOkResponse({ type: PaymentResponseDto })
  @ApiBadRequestResponse({ description: 'ID inválido' })
  @ApiNotFoundResponse({ description: 'Pagamento não encontrado' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(await this.paymentsService.findOne(id));
  }

  @Post(':id/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Aprova um pagamento' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite aprovação')
  async approve(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.approve(id, dto?.reason),
    );
  }

  @Post(':id/decline')
  @HttpCode(200)
  @ApiOperation({ summary: 'Recusa um pagamento' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite recusa')
  async decline(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.decline(id, dto?.reason),
    );
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancela um pagamento pendente' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite cancelamento')
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.cancel(id, dto?.reason),
    );
  }

  @Post(':id/capture')
  @HttpCode(200)
  @ApiOperation({
    summary: '[Exclusivo para cartão] Captura um pagamento aprovado',
  })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite captura')
  async capture(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.capture(id, dto?.reason),
    );
  }

  @Post(':id/refund')
  @HttpCode(200)
  @ApiOperation({ summary: 'Estorna um pagamento aprovado' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite estorno')
  async refund(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.refund(id, dto?.reason),
    );
  }

  @Post(':id/expire')
  @HttpCode(200)
  @ApiOperation({ summary: 'Expira um pagamento' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite essa operação')
  async expire(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.expire(id, dto?.reason),
    );
  }

  @Post(':id/retry')
  @HttpCode(200)
  @ApiOperation({
    summary: '[Apenas pagamentos recusados] Tentar um pagamento novamente',
  })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite uma nova tentativa')
  async retry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.retry(id, dto?.reason),
    );
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirma um pagamento' })
  @ApiBody({ type: PaymentOperationDto, required: false })
  @ApiPaymentOperation('Status atual não permite confirmação')
  async confirm(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto?: PaymentOperationDto,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(
      await this.paymentsService.confirm(id, dto?.reason),
    );
  }

  @Post(':id/reconcile')
  @HttpCode(200)
  @ApiOperation({
    summary:
      '[Administrativo] Reconcilia um pagamento (sincronização e recuperação de consistência entre banco e gateway)',
  })
  @ApiPaymentOperation('Pagamento não pode ser reconciliado')
  async reconcile(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentResponseDto> {
    return PaymentResponseDto.from(await this.paymentsService.reconcile(id));
  }
}
