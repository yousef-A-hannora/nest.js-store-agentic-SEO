import { Controller, Get, Header } from '@nestjs/common';
import { SeoService } from './seo.service';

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
}
