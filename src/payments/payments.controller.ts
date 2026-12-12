import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dtos/create-payment.dto';
import { ConfirmPaymentDto } from './dtos/confirm-payment.dto';
import { PaymentWebhookDto } from './dtos/payment-webhook.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';
import { currentUser } from '../Users/decorators/current-user.decorator';
import type { JWTPayload } from '../Users/decorators/current-user.decorator';

@Controller('api/payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @UseGuards(authGuardJWT)
  initiatePayment(
    @Body() dto: CreatePaymentDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.paymentsService.initiatePayment(payload.Id, dto);
  }

  @Get('order/:orderId')
  @UseGuards(authGuardJWT)
  findByOrder(
    @Param('orderId', ParseIntPipe) orderId: number,
    @currentUser() payload: JWTPayload,
  ) {
    return this.paymentsService.findByOrder(orderId, payload.Id, payload.role);
  }

  @Patch(':id/confirm')
  @UseGuards(authGuardJWT)
  confirmPayment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ConfirmPaymentDto,
    @currentUser() payload: JWTPayload,
  ) {
    return this.paymentsService.confirmPayment(
      id,
      payload.Id,
      payload.role,
      dto,
    );
  }

  @Patch(':id/refund')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN)
  refundPayment(@Param('id', ParseIntPipe) id: number) {
    return this.paymentsService.refundPayment(id);
  }

  @Post('webhook')
  handleWebhook(
    @Body() dto: PaymentWebhookDto,
    @Headers('x-webhook-secret') webhookSecret?: string,
  ) {
    return this.paymentsService.handleWebhook(dto, webhookSecret);
  }
}
