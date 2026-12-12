import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { McpAuthGuard } from './mcp-auth.guard';
import { McpToolsService } from './mcp-tools.service';
import { productService } from '../products/products.service';
import { SeoService } from '../seo/seo.service';
import { CategoriesService } from '../categories/categories.service';
import { SeoStatus } from '../utils/enums';

describe('McpAuthGuard & McpToolsService', () => {
  describe('McpAuthGuard', () => {
    const createCtx = (headers: Record<string, string>) =>
      ({
        switchToHttp: () => ({
          getRequest: () => ({ headers }),
        }),
      }) as unknown as ExecutionContext;

    it('throws ServiceUnavailableException when MCP_API_KEY is missing', () => {
      const guard = new McpAuthGuard({
        get: jest.fn().mockReturnValue(undefined),
      } as unknown as ConfigService);

      expect(() => guard.canActivate(createCtx({}))).toThrow(
        ServiceUnavailableException,
      );
    });

    it('throws UnauthorizedException when key is missing or invalid', () => {
      const guard = new McpAuthGuard({
        get: jest.fn().mockReturnValue('secret-mcp-key'),
      } as unknown as ConfigService);

      expect(() => guard.canActivate(createCtx({}))).toThrow(
        UnauthorizedException,
      );
      expect(() =>
        guard.canActivate(createCtx({ authorization: 'Bearer wrong' })),
      ).toThrow(UnauthorizedException);
    });

    it('allows Bearer token or x-mcp-api-key header matching MCP_API_KEY', () => {
      const guard = new McpAuthGuard({
        get: jest.fn().mockReturnValue('secret-mcp-key'),
      } as unknown as ConfigService);

      expect(
        guard.canActivate(
          createCtx({ authorization: 'Bearer secret-mcp-key' }),
        ),
      ).toBe(true);
      expect(
        guard.canActivate(createCtx({ 'x-mcp-api-key': 'secret-mcp-key' })),
      ).toBe(true);
    });
  });

  describe('McpToolsService', () => {
    let toolsService: McpToolsService;
    let productsSvc: {
      getAll: jest.Mock;
      getOneBy: jest.Mock;
      getOneBySlug: jest.Mock;
    };
    let seoSvc: {
      auditProducts: jest.Mock;
      updateProductSeo: jest.Mock;
      getSitemapEntries: jest.Mock;
    };
    let categoriesSvc: { findAll: jest.Mock };

    beforeEach(async () => {
      productsSvc = {
        getAll: jest.fn(),
        getOneBy: jest.fn(),
        getOneBySlug: jest.fn(),
      };
      seoSvc = {
        auditProducts: jest.fn(),
        updateProductSeo: jest.fn(),
        getSitemapEntries: jest.fn(),
      };
      categoriesSvc = { findAll: jest.fn() };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          McpToolsService,
          { provide: productService, useValue: productsSvc },
          { provide: SeoService, useValue: seoSvc },
          { provide: CategoriesService, useValue: categoriesSvc },
        ],
      }).compile();

      toolsService = module.get(McpToolsService);
    });

    it('exposes all 6 store SEO tools', () => {
      const names = toolsService.getToolDefinitions().map((t) => t.name);
      expect(names).toEqual([
        'list_products',
        'get_product',
        'audit_products_seo',
        'update_product_seo',
        'list_categories',
        'get_sitemap',
      ]);
    });

    it('validates get_product requires id or slug', async () => {
      const getProductTool = toolsService
        .getToolDefinitions()
        .find((t) => t.name === 'get_product')!;

      await expect(getProductTool.execute({})).rejects.toThrow(
        BadRequestException,
      );

      productsSvc.getOneBySlug.mockResolvedValue({ id: 5, slug: 'mouse' });
      const bySlug = await getProductTool.execute({ slug: 'mouse' });
      expect(bySlug).toEqual({ id: 5, slug: 'mouse' });
    });

    it('supports dryRun preview and LOCKED protection in update_product_seo', async () => {
      const updateTool = toolsService
        .getToolDefinitions()
        .find((t) => t.name === 'update_product_seo')!;

      productsSvc.getOneBy.mockResolvedValueOnce({
        id: 10,
        slug: 'locked-item',
        seoStatus: SeoStatus.LOCKED,
      });

      await expect(
        updateTool.execute(
          { productId: 10, metaTitle: 'New Title' },
          { dryRun: true },
        ),
      ).rejects.toThrow(ConflictException);

      productsSvc.getOneBy.mockResolvedValueOnce({
        id: 11,
        slug: 'pending-item',
        seoStatus: SeoStatus.PENDING,
      });

      const preview = (await updateTool.execute(
        { productId: 11, metaTitle: 'Optimized Title' },
        { dryRun: true },
      )) as { dryRun: boolean; proposedChanges: { metaTitle: string } };

      expect(preview.dryRun).toBe(true);
      expect(preview.proposedChanges.metaTitle).toBe('Optimized Title');
      expect(seoSvc.updateProductSeo).not.toHaveBeenCalled();

      seoSvc.updateProductSeo.mockResolvedValueOnce({
        id: 11,
        seoStatus: SeoStatus.OPTIMIZED,
      });
      await updateTool.execute({
        productId: 11,
        metaTitle: 'Optimized Title',
      });
      expect(seoSvc.updateProductSeo).toHaveBeenCalledWith(11, {
        metaTitle: 'Optimized Title',
        force: undefined,
      });
    });
  });
});
