import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { pickLocale, translator, type MessageKey } from '@pehlook/i18n';
import type { Request, Response } from 'express';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const byStatus = {
  400: 'INVALID_REQUEST',
  401: 'SIGN_IN_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  429: 'TOO_MANY_REQUESTS',
  500: 'SERVER_ERROR',
} as const;
type ProblemCode = (typeof byStatus)[keyof typeof byStatus];

export class ProblemDto extends createZodDto(
  z.object({
    type: z.string(),
    title: z.string(),
    status: z.number().int(),
    code: z.string(),
    requestId: z.uuid(),
  }),
) {}

/** Turns every error into application/problem+json, without leaking what went wrong inside. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger(ProblemFilter.name);

  catch(error: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const requestId = res.locals['requestId'] as string;

    const status = statusOf(error);
    if (status >= 500) {
      this.logger.error(
        { requestId, error: error instanceof Error ? error.message : 'Unknown error' },
        error instanceof Error ? error.stack : undefined,
      );
    }

    const code: ProblemCode =
      byStatus[status as keyof typeof byStatus] ??
      (status >= 500 ? 'SERVER_ERROR' : 'INVALID_REQUEST');
    const translate = translator(pickLocale(req.headers['accept-language']));
    res
      .status(status)
      .type('application/problem+json')
      .send(
        JSON.stringify({
          type: 'about:blank',
          title: translate(`errors.${code}` satisfies MessageKey),
          status,
          code,
          requestId,
        } satisfies ProblemDto),
      );
  }
}

/** Express reports bad JSON and oversized bodies with its own `status`, not an HttpException. */
function statusOf(error: unknown): number {
  if (error instanceof HttpException) return error.getStatus();
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && status >= 400 && status < 500 ? status : 500;
}
