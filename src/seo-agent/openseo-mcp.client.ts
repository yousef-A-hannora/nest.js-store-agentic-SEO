import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MCPAdapter } from '@langchain/mcp-adapters';
import type { DynamicStructuredTool } from '@langchain/core/tools';

export interface LoadedOpenSeoTools {
  tools: DynamicStructuredTool[];
  connected: boolean;
  close: () => Promise<void>;
}

@Injectable()
export class OpenSeoMcpClient {
  private readonly logger = new Logger(OpenSeoMcpClient.name);

  constructor(private readonly configService: ConfigService) {}

  getServerUrl(): string {
    return (
      this.configService.get<string>('OPENSEO_MCP_URL') ||
      'https://app.openseo.so/mcp'
    );
  }

  isConfigured(): boolean {
    return Boolean(this.configService.get<string>('OPENSEO_API_KEY'));
  }

  async loadTools(): Promise<LoadedOpenSeoTools> {
    const apiKey = this.configService.get<string>('OPENSEO_API_KEY');
    if (!apiKey) {
      this.logger.warn(
        'OPENSEO_API_KEY is not configured; continuing with Store SEO tools only.',
      );
      return {
        tools: [],
        connected: false,
        close: () => Promise.resolve(),
      };
    }

    const adapter = new MCPAdapter({
      onConnectionError: 'ignore',
      servers: {
        openseo: {
          transport: 'http',
          url: this.getServerUrl(),
          headers: {
            Authorization: `Bearer ${apiKey}`,
          },
        },
      },
    });

    try {
      const tools = await adapter.listTools();
      return {
        tools,
        connected: tools.length > 0,
        close: () => adapter.close(),
      };
    } catch (err: unknown) {
      this.logger.warn(
        `Failed to load OpenSEO MCP tools: ${err instanceof Error ? err.message : String(err)}`,
      );
      await adapter.close().catch(() => undefined);
      return {
        tools: [],
        connected: false,
        close: () => Promise.resolve(),
      };
    }
  }
}
