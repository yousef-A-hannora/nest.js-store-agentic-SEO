import { Module } from '@nestjs/common';
import { productsModule } from '../products/products.module';
import { SeoModule } from '../seo/seo.module';
import { CategoriesModule } from '../categories/categories.module';
import { McpController } from './mcp.controller';
import { McpService } from './mcp.service';
import { McpToolsService } from './mcp-tools.service';
import { McpAuthGuard } from './mcp-auth.guard';

@Module({
  imports: [productsModule, SeoModule, CategoriesModule],
  controllers: [McpController],
  providers: [McpToolsService, McpService, McpAuthGuard],
  exports: [McpToolsService, McpService],
})
export class McpModule {}
