import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

const logger = new Logger('Request');

/**
 * Gives every request an ID and logs it when done. It logs the route pattern, never the real
 * address, because private links carry secrets in their address.
 */
export function requestId(req: Request, res: Response, next: NextFunction): void {
  const id = randomUUID();
  const started = performance.now();
  res.locals['requestId'] = id;
  res.setHeader('X-Request-Id', id);
  res.on('finish', () => {
    const route: unknown = req.route?.path;
    logger.log({
      requestId: id,
      method: req.method,
      route: typeof route === 'string' && res.statusCode !== 404 ? route : 'unmatched',
      status: res.statusCode,
      ms: Math.round(performance.now() - started),
    });
  });
  next();
}
