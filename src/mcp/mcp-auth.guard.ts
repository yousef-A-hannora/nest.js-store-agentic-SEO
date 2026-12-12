import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

@Injectable()
export class McpAuthGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const expectedKey = this.configService.get<string>('MCP_API_KEY');
    if (!expectedKey) {
      throw new ServiceUnavailableException('MCP_API_KEY is not configured');
    }

    const req = context.switchToHttp().getRequest<Request>();
    const headerKey = req.headers['x-mcp-api-key'];
    const authHeader = req.headers.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;

    const providedKey =
      typeof headerKey === 'string' ? headerKey.trim() : bearerToken;

    if (!providedKey || providedKey !== expectedKey) {
      throw new UnauthorizedException('Invalid or missing MCP API key');
    }

    return true;
  }
}
