import { Injectable, Logger } from '@nestjs/common';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { McpToolsService } from './mcp-tools.service';

@Injectable()
export class McpService {
  private readonly logger = new Logger(McpService.name);

  constructor(private readonly mcpToolsService: McpToolsService) {}

  private createStatelessServer(): McpServer {
    const server = new McpServer(
      {
        name: 'nestjs-store-seo-mcp',
        version: '1.0.0',
      },
      {
        capabilities: {
          tools: {},
        },
      },
    );

    for (const def of this.mcpToolsService.getToolDefinitions()) {
      server.registerTool(
        def.name,
        {
          description: def.description,
          inputSchema: def.inputSchema,
        },
        async (args) => {
          try {
            const result = await def.execute(args ?? {});
            return {
              content: [
                {
                  type: 'text' as const,
                  text: JSON.stringify(result, null, 2),
                },
              ],
            };
          } catch (err: unknown) {
            const message =
              err instanceof Error ? err.message : 'Tool execution failed';
            return {
              isError: true,
              content: [
                {
                  type: 'text' as const,
                  text: JSON.stringify({ error: message }),
                },
              ],
            };
          }
        },
      );
    }

    return server;
  }

  async handleRequest(req: Request, res: Response): Promise<void> {
    const server = this.createStatelessServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on('close', () => {
      void transport.close().catch(() => undefined);
      void server.close().catch(() => undefined);
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err: unknown) {
      this.logger.error('Failed to handle MCP request', err);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: '2.0',
          error: {
            code: -32603,
            message: 'Internal MCP server error',
          },
          id: null,
        });
      }
    }
  }
}
