import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { SeoService } from './seo.service';
import { UpdateProductSeoDto } from './dtos/update-product-seo.dto';
import { authGuardJWT } from '../auth/guards/auth.guard';
import { rolesGuard } from '../auth/guards/auth-roles.guard';
import { Roles } from '../auth/decorators/user-role.decorator';
import { roles, SeoStatus } from '../utils/enums';

@Controller()
export class SeoController {
  constructor(private readonly seoService: SeoService) {}

  @Get('sitemap.xml')
  @Header('Content-Type', 'application/xml')
  getSitemapXml(): Promise<string> {
    return this.seoService.generateSitemapXml();
  }

  @Get('robots.txt')
  @Header('Content-Type', 'text/plain')
  getRobotsTxt(): string {
    return this.seoService.generateRobotsTxt();
  }

  @Get('api/seo/sitemap')
  getSitemapEntries() {
    return this.seoService.getSitemapEntries();
  }

  @Get('api/seo/redirects/:oldSlug')
  getRedirect(@Param('oldSlug') oldSlug: string) {
    return this.seoService.findRedirect(oldSlug);
  }

  @Get('api/seo/audit')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  auditProducts(@Query('status') status?: SeoStatus) {
    return this.seoService.auditProducts(status);
  }

  @Patch('api/seo/products/:id')
  @UseGuards(authGuardJWT, rolesGuard)
  @Roles(roles.ADMIN, roles.TRADER)
  updateProductSeo(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateProductSeoDto,
  ) {
    return this.seoService.updateProductSeo(id, dto);
  }
}
