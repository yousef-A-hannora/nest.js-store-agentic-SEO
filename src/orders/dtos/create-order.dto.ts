import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { PaymentMethod } from '../../utils/enums';

export class CreateOrderDto {
  @IsInt()
  @Min(1)
  addressId: number;

  @IsOptional()
  @IsEnum(PaymentMethod)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsString()
  @Length(1, 500)
  notes?: string;
}
