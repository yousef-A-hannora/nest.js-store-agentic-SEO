import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { catchError, from, Observable, of, switchMap, tap } from 'rxjs';
import type { Request } from 'express';
import { redisClient } from '../redis';

@Injectable()
export class ProductsCacheInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    if (!redisClient.isOpen) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const cacheKey = `products:${request.originalUrl}`;

    return from(redisClient.get(cacheKey)).pipe(
      catchError(() => of(null)),
      switchMap((cached) => {
        if (cached) {
          return of(JSON.parse(cached));
        }
        return next.handle().pipe(
          tap((data) => {
            if (redisClient.isOpen) {
              void redisClient
                .set(cacheKey, JSON.stringify(data), { EX: 60 })
                .catch(() => undefined);
            }
          }),
        );
      }),
    );
  }
}
