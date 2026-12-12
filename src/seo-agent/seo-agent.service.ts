import {
  ConflictException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOpenAI } from '@langchain/openai';
import { createAgent, tool } from 'langchain';
import type { ClientTool, ServerTool } from '@langchain/core/tools';
import { McpToolsService } from '../mcp/mcp-tools.service';
import { SeoService } from '../seo/seo.service';
import { productService } from '../products/products.service';
import { SeoStatus } from '../utils/enums';
import { OpenSeoMcpClient } from './openseo-mcp.client';
import {
  OptimizeBatchDto,
  OptimizeProductDto,
} from './dtos/optimize-product.dto';

export interface AgentToolCallTrace {
  name: string;
  input: Record<string, unknown>;
}

@Injectable()
export class SeoAgentService {
  private readonly logger = new Logger(SeoAgentService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly mcpToolsService: McpToolsService,
    private readonly seoService: SeoService,
    private readonly productsService: productService,
    private readonly openSeoClient: OpenSeoMcpClient,
  ) {}

  getStatus() {
    const llmKey =
      this.configService.get<string>('OPENROUTER_API_KEY') ||
      this.configService.get<string>('LLM_API_KEY') ||
      this.configService.get<string>('OPENAI_API_KEY');
    const llmModel =
      this.configService.get<string>('LLM_MODEL') ||
      'nvidia/nemotron-3-ultra-550b-a55b:free';
    const llmBaseUrl =
      this.configService.get<string>('LLM_BASE_URL') ||
      'https://openrouter.ai/api/v1';
    const maxCostUsd = Number(
      this.configService.get<string>('OPENSEO_MAX_COST_USD') || 0.1,
    );

    return {
      llmConfigured: Boolean(llmKey),
      llmModel,
      llmBaseUrl,
      openSeoConfigured: this.openSeoClient.isConfigured(),
      openSeoUrl: this.openSeoClient.getServerUrl(),
      mcpServerConfigured: Boolean(
        this.configService.get<string>('MCP_API_KEY'),
      ),
      maxCostUsd,
    };
  }

  protected buildChatModel(): ChatOpenAI {
    const apiKey =
      this.configService.get<string>('OPENROUTER_API_KEY') ||
      this.configService.get<string>('LLM_API_KEY') ||
      this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'OPENROUTER_API_KEY, LLM_API_KEY, or OPENAI_API_KEY is not configured',
      );
    }

    const model =
      this.configService.get<string>('LLM_MODEL') ||
      'nvidia/nemotron-3-ultra-550b-a55b:free';
    const baseURL =
      this.configService.get<string>('LLM_BASE_URL') ||
      'https://openrouter.ai/api/v1';
    const siteUrl =
      this.configService.get<string>('SITE_URL') ||
      this.configService.get<string>('FRONTEND_URL') ||
      'http://localhost:3001';

    return new ChatOpenAI({
      apiKey,
      model,
      temperature: 0.2,
      configuration: {
        baseURL,
        ...(baseURL.includes('openrouter.ai')
          ? {
              defaultHeaders: {
                'HTTP-Referer': siteUrl,
                'X-Title': 'NestJS Store SEO Agent',
              },
            }
          : {}),
      },
    });
  }

  protected async invokeLangChainAgent(params: {
    model: ChatOpenAI;
    tools: Array<ClientTool | ServerTool>;
    systemPrompt: string;
    userPrompt: string;
  }): Promise<string> {
    const agent = createAgent({
      model: params.model,
      tools: params.tools,
      systemPrompt: params.systemPrompt,
    });

    const result = await agent.invoke({
      messages: [{ role: 'user', content: params.userPrompt }],
    });

    const messages = result.messages ?? [];
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage) {
      return '';
    }

    if (typeof lastMessage.content === 'string') {
      return lastMessage.content;
    }

    if (Array.isArray(lastMessage.content)) {
      return lastMessage.content
        .map((part) => {
          if (typeof part === 'string') return part;
          if (
            part &&
            typeof part === 'object' &&
            'text' in part &&
            typeof part.text === 'string'
          ) {
            return part.text;
          }
          return '';
        })
        .filter(Boolean)
        .join('\n');
    }

    return '';
  }

  private buildStoreLangChainTools(options: {
    dryRun: boolean;
    force: boolean;
    toolCalls: AgentToolCallTrace[];
    onUpdateResult: (result: Record<string, unknown>) => void;
  }): ClientTool[] {
    return this.mcpToolsService.getToolDefinitions().map((def) =>
      tool(
        async (input: Record<string, unknown>) => {
          options.toolCalls.push({ name: def.name, input });
          const output = await def.execute(input, {
            dryRun: options.dryRun,
            force: options.force,
          });
          if (
            def.name === 'update_product_seo' &&
            output &&
            typeof output === 'object'
          ) {
            options.onUpdateResult(output as Record<string, unknown>);
          }
          return JSON.stringify(output);
        },
        {
          name: def.name,
          description: def.description,
          schema: def.inputSchema,
        },
      ),
    );
  }

  async optimizeProduct(productId: number, dto: OptimizeProductDto = {}) {
    const dryRun = dto.dryRun ?? true;
    const force = dto.force ?? false;
    const maxCostUsd =
      dto.maxCostUsd ??
      Number(this.configService.get<string>('OPENSEO_MAX_COST_USD') || 0.1);

    const product = await this.productsService.getOneBy(productId);
    if (product.seoStatus === SeoStatus.LOCKED && !force) {
      throw new ConflictException(
        'Product SEO is locked. Pass force=true to override.',
      );
    }

    const model = this.buildChatModel();
    const openSeo = await this.openSeoClient.loadTools();

    const toolCalls: AgentToolCallTrace[] = [];
    let proposedChanges: Record<string, unknown> | null = null;
    let applied = false;

    const storeTools = this.buildStoreLangChainTools({
      dryRun,
      force,
      toolCalls,
      onUpdateResult: (res) => {
        if (res.dryRun === true) {
          proposedChanges =
            (res.proposedChanges as Record<string, unknown>) ?? res;
          applied = false;
        } else {
          proposedChanges = res;
          applied = true;
        }
      },
    });

    const targetLocale = dto.targetLocale ?? product.targetLocale ?? 'en-US';
    const targetCountry = dto.targetCountry ?? product.targetCountry ?? 'US';

    const systemPrompt = [
      'You are an expert e-commerce SEO and AI-Visibility (GEO) specialist.',
      'You have Store SEO tools (list_products, get_product, audit_products_seo, update_product_seo, list_categories, get_sitemap)',
      openSeo.connected
        ? 'and OpenSEO MCP tools for keyword research, SERP analysis, competitor insights, and AI visibility.'
        : '(OpenSEO external tools are not connected in this run; optimize directly using the store product and category context.)',
      `Strict cost guardrail: if calling any paid OpenSEO tool, always pass max_cost_usd <= ${maxCostUsd} (and prefer lightweight/batched calls).`,
      'Optimization goals for the target product:',
      '- metaTitle: 50-60 characters (max 70), compelling and keyword-rich.',
      '- metaDescription: 140-160 characters (max 170) with clear value proposition.',
      '- h1Title, focusKeyword, keywords, shortDescription, thumbnailAlt, and alt texts for images.',
      '- AI Visibility fields: concise highlights[], buyer-intent useCases[], and helpful faqs[].',
      `Target locale: ${targetLocale}, Target country: ${targetCountry}.`,
      `Execution mode: ${dryRun ? 'DRY RUN (preview only; call update_product_seo to validate and record your proposed changes)' : 'LIVE (call update_product_seo to persist optimized SEO fields)'}.`,
      'Always finish by calling update_product_seo for the target productId, then provide a concise summary.',
    ].join('\n');

    const userPrompt = [
      `Optimize SEO for product #${product.id}:`,
      JSON.stringify({
        id: product.id,
        title: product.title,
        slug: product.slug,
        description: product.description,
        shortDescription: product.shortDescription,
        price: product.price,
        currency: product.currency,
        brand: product.brand,
        category: product.category?.name ?? null,
        thumbnailUrl: product.thumbnailUrl,
        thumbnailAlt: product.thumbnailAlt,
        images: product.images,
        currentSeo: product.seo,
        highlights: product.highlights,
        useCases: product.useCases,
        faqs: product.faqs,
        targetLocale,
        targetCountry,
      }),
      dto.instructions ? `Extra instructions: ${dto.instructions}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const summary = await this.invokeLangChainAgent({
        model,
        tools: [...storeTools, ...openSeo.tools],
        systemPrompt,
        userPrompt,
      });

      return {
        productId: product.id,
        dryRun,
        openSeoConnected: openSeo.connected,
        openSeoToolCount: openSeo.tools.length,
        summary,
        proposedChanges,
        applied,
        toolCalls,
      };
    } finally {
      await openSeo.close().catch(() => undefined);
    }
  }

  async optimizeBatch(dto: OptimizeBatchDto = {}) {
    const limit = dto.limit ?? 5;
    const status = dto.status ?? SeoStatus.PENDING;
    const dryRun = dto.dryRun ?? true;
    const force = dto.force ?? false;

    const audit = await this.seoService.auditProducts(status);
    const candidates = audit.items
      .filter((item) => force || item.seoStatus !== SeoStatus.LOCKED)
      .slice(0, limit);

    const results: Array<{
      productId: number;
      status: 'success' | 'error';
      applied?: boolean;
      summary?: string;
      error?: string;
    }> = [];

    for (const item of candidates) {
      try {
        const res = await this.optimizeProduct(item.id, {
          dryRun,
          force,
          maxCostUsd: dto.maxCostUsd,
          targetLocale: dto.targetLocale,
          targetCountry: dto.targetCountry,
        });
        results.push({
          productId: item.id,
          status: 'success',
          applied: res.applied,
          summary: res.summary,
        });
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(
          `Batch optimization failed for product #${item.id}: ${message}`,
        );
        results.push({
          productId: item.id,
          status: 'error',
          error: message,
        });
      }
    }

    return {
      totalProcessed: results.length,
      dryRun,
      results,
    };
  }
}
