import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { PaymentStatus } from '../../utils/enums';

export class PaymentWebhookDto {
  @IsString()
  @IsNotEmpty()
  transactionRef: string;

  @IsEnum(PaymentStatus)
  status: PaymentStatus;
}
