import { IsEnum } from 'class-validator';
import { OrderStatus } from '../../utils/enums';

export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;
}
