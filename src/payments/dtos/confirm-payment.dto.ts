import { IsOptional, IsString, Length } from 'class-validator';

export class ConfirmPaymentDto {
  @IsOptional()
  @IsString()
  @Length(3, 120)
  transactionRef?: string;
}
