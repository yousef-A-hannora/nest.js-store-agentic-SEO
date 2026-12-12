import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { PaymentMethod } from '../../utils/enums';

export class CreatePaymentDto {
  @IsInt()
  @Min(1)
  orderId: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  method?: PaymentMethod;

  @IsOptional()
  @IsString()
  @Length(3, 10)
  currency?: string;
}
