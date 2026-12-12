import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dtos/create-order.dto';
import { UpdateOrderStatusDto } from './dtos/update-order-status.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller('api/orders')
@UseGuards(authGuardJWT)
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post('checkout')
  checkout(@Body() dto: CreateOrderDto, @currentUser() payload: JWTPayload) {
    return this.ordersService.checkout(payload.Id, dto);
  }

  @Get('my')
  findMyOrders(@currentUser() payload: JWTPayload) {
    return this.ordersService.findUserOrders(payload.Id);
  }

  @Get()
  @UseGuards(rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  findAll() {
    return this.ordersService.findAll();
  }

  @Get(':id')
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.ordersService.findOne(id, payload.Id, payload.role);
  }

  @Patch(':id/cancel')
  cancelOrder(
    @Param('id', ParseIntPipe) id: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.ordersService.cancelOrder(id, payload.Id);
  }

  @Patch(':id/status')
  @UseGuards(rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, dto.status);
  }
}
