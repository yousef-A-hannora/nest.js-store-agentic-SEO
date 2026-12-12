import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { SeoAgentService } from './seo-agent.service';
import { OpenSeoMcpClient } from './openseo-mcp.client';
import { McpToolsService } from '../mcp/mcp-tools.service';
import { SeoService } from '../seo/seo.service';
import { productService } from '../products/products.service';
import { CategoriesService } from '../categories/categories.service';
import { SeoStatus } from '../utils/enums';

describe('SeoAgentService', () => {
  let service: SeoAgentService;
  let configValues: Record<string, string | undefined>;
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
  let openSeoClient: {
    isConfigured: jest.Mock;
    getServerUrl: jest.Mock;
    loadTools: jest.Mock;
  };
  let closeMock: jest.Mock;

  beforeEach(async () => {
    configValues = {
      OPENROUTER_API_KEY: 'test-or-key',
      OPENSEO_API_KEY: 'test-openseo-key',
      OPENSEO_MCP_URL: 'https://app.openseo.so/mcp',
      OPENSEO_MAX_COST_USD: '0.10',
      MCP_API_KEY: 'test-mcp-key',
    };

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
    closeMock = jest.fn().mockResolvedValue(undefined);
    openSeoClient = {
      isConfigured: jest.fn(() => Boolean(configValues.OPENSEO_API_KEY)),
      getServerUrl: jest.fn(() => configValues.OPENSEO_MCP_URL),
      loadTools: jest.fn().mockResolvedValue({
        tools: [],
        connected: true,
        close: closeMock,
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeoAgentService,
        McpToolsService,
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => configValues[key]) },
        },
        { provide: SeoService, useValue: seoSvc },
        { provide: productService, useValue: productsSvc },
        { provide: CategoriesService, useValue: { findAll: jest.fn() } },
        { provide: OpenSeoMcpClient, useValue: openSeoClient },
      ],
    }).compile();

    service = module.get(SeoAgentService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports agent and integration configuration status', () => {
    const status = service.getStatus();
    expect(status).toEqual({
      llmConfigured: true,
      llmModel: 'nvidia/nemotron-3-ultra-550b-a55b:free',
      llmBaseUrl: 'https://openrouter.ai/api/v1',
      openSeoConfigured: true,
      openSeoUrl: 'https://app.openseo.so/mcp',
      mcpServerConfigured: true,
      maxCostUsd: 0.1,
    });
  });

  it('throws ConflictException when product is LOCKED and force=false', async () => {
    productsSvc.getOneBy.mockResolvedValue({
      id: 1,
      title: 'Locked Product',
      seoStatus: SeoStatus.LOCKED,
    });

    await expect(service.optimizeProduct(1, { dryRun: true })).rejects.toThrow(
      ConflictException,
    );
  });

  it('throws ServiceUnavailableException when LLM API key is missing', async () => {
    configValues.OPENROUTER_API_KEY = undefined;
    configValues.LLM_API_KEY = undefined;
    configValues.OPENAI_API_KEY = undefined;
    productsSvc.getOneBy.mockResolvedValue({
      id: 1,
      title: 'Unlocked Product',
      seoStatus: SeoStatus.PENDING,
    });

    await expect(service.optimizeProduct(1, { dryRun: true })).rejects.toThrow(
      ServiceUnavailableException,
    );
  });

  it('runs in dryRun mode without persisting changes and closes OpenSEO client', async () => {
    productsSvc.getOneBy.mockResolvedValue({
      id: 2,
      title: 'Wireless Mouse',
      slug: 'wireless-mouse',
      description: 'Silent ergonomic mouse',
      price: 29.99,
      currency: 'USD',
      seoStatus: SeoStatus.PENDING,
      images: [],
    });

    const invokeSpy = jest
      .spyOn(
        service as unknown as {
          invokeLangChainAgent: (params: {
            tools: Array<{
              invoke: (input: Record<string, unknown>) => Promise<string>;
            }>;
          }) => Promise<string>;
        },
        'invokeLangChainAgent',
      )
      .mockImplementation(async ({ tools }) => {
        const updateTool = tools.find(
          (t) =>
            'name' in t &&
            (t as { name: string }).name === 'update_product_seo',
        );
        if (updateTool) {
          await updateTool.invoke({
            productId: 2,
            metaTitle: 'Wireless Silent Mouse - Ergonomic USB Mouse',
          });
        }
        return 'Previewed SEO optimization.';
      });

    const result = await service.optimizeProduct(2, { dryRun: true });
    expect(invokeSpy).toHaveBeenCalled();
    expect(result.dryRun).toBe(true);
    expect(result.applied).toBe(false);
    expect(result.proposedChanges).toEqual(
      expect.objectContaining({
        metaTitle: 'Wireless Silent Mouse - Ergonomic USB Mouse',
      }),
    );
    expect(seoSvc.updateProductSeo).not.toHaveBeenCalled();
    expect(closeMock).toHaveBeenCalled();
  });

  it('persists changes when dryRun=false', async () => {
    productsSvc.getOneBy.mockResolvedValue({
      id: 3,
      title: 'Mechanical Keyboard',
      slug: 'mechanical-keyboard',
      description: 'Tactile keyboard',
      price: 89.99,
      currency: 'USD',
      seoStatus: SeoStatus.PENDING,
      images: [],
    });
    seoSvc.updateProductSeo.mockResolvedValue({
      id: 3,
      seoStatus: SeoStatus.OPTIMIZED,
    });

    jest
      .spyOn(
        service as unknown as {
          invokeLangChainAgent: (params: {
            tools: Array<{
              invoke: (input: Record<string, unknown>) => Promise<string>;
            }>;
          }) => Promise<string>;
        },
        'invokeLangChainAgent',
      )
      .mockImplementation(async ({ tools }) => {
        const updateTool = tools.find(
          (t) =>
            'name' in t &&
            (t as { name: string }).name === 'update_product_seo',
        );
        if (updateTool) {
          await updateTool.invoke({
            productId: 3,
            metaTitle: 'Mechanical Keyboard - Tactile Switches',
          });
        }
        return 'Applied SEO optimization.';
      });

    const result = await service.optimizeProduct(3, { dryRun: false });
    expect(result.applied).toBe(true);
    expect(seoSvc.updateProductSeo).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        metaTitle: 'Mechanical Keyboard - Tactile Switches',
      }),
    );
    expect(closeMock).toHaveBeenCalled();
  });

  it('skips LOCKED items and processes up to limit in optimizeBatch', async () => {
    seoSvc.auditProducts.mockResolvedValue({
      total: 3,
      items: [
        { id: 1, seoStatus: SeoStatus.LOCKED },
        { id: 2, seoStatus: SeoStatus.PENDING },
        { id: 3, seoStatus: SeoStatus.PENDING },
      ],
    });

    const optimizeSpy = jest
      .spyOn(service, 'optimizeProduct')
      .mockResolvedValue({
        productId: 2,
        dryRun: true,
        openSeoConnected: true,
        openSeoToolCount: 0,
        summary: 'Done',
        proposedChanges: null,
        applied: false,
        toolCalls: [],
      });

    const batch = await service.optimizeBatch({
      limit: 1,
      status: SeoStatus.PENDING,
      dryRun: true,
    });

    expect(batch.totalProcessed).toBe(1);
    expect(optimizeSpy).toHaveBeenCalledTimes(1);
    expect(optimizeSpy).toHaveBeenCalledWith(2, expect.any(Object));
  });
});
