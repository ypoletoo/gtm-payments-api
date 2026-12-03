import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class PaymentOperationDto {
  @ApiPropertyOptional({
    description: 'Motivo opcional da operação',
    example: 'teste',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}
