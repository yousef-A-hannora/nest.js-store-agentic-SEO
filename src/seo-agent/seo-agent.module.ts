import { Module } from '@nestjs/common';
import { McpModule } from '../mcp/mcp.module';
import { SeoModule } from '../seo/seo.module';
import { productsModule } from '../products/products.module';
import { OpenSeoMcpClient } from './openseo-mcp.client';
import { SeoAgentService } from './seo-agent.service';
import { SeoAgentController } from './seo-agent.controller';

@Module({
  imports: [McpModule, SeoModule, productsModule],
  controllers: [SeoAgentController],
  providers: [OpenSeoMcpClient, SeoAgentService],
  exports: [SeoAgentService],
})
export class SeoAgentModule {}
