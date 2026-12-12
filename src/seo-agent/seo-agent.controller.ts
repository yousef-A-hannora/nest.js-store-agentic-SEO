import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SeoAgentService } from './seo-agent.service';
import {
  OptimizeBatchDto,
  OptimizeProductDto,
} from './dtos/optimize-product.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles } from '../utils/enums';

@Controller('api/seo-agent')
@UseGuards(authGuardJWT, rolesGuard)
@Roles(roles.ADMIN, roles.TRADER)
export class SeoAgentController {
  constructor(private readonly seoAgentService: SeoAgentService) {}

  @Get('status')
  getStatus() {
    return this.seoAgentService.getStatus();
  }

  @Post('optimize/:productId')
  optimizeProduct(
    @Param('productId', ParseIntPipe) productId: number,
    @Body() dto: OptimizeProductDto,
  ) {
    return this.seoAgentService.optimizeProduct(productId, dto);
  }

  @Post('optimize-batch')
  optimizeBatch(@Body() dto: OptimizeBatchDto) {
    return this.seoAgentService.optimizeBatch(dto);
  }
}
