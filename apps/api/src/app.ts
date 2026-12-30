import 'reflect-metadata';
import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import { cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app.module.js';
import { ProblemDto } from './common/problem.js';
import { requestId } from './common/request-id.js';
import type { Config } from './config.js';

export async function createApp(
  config: Pick<Config, 'WEB_ORIGINS'>,
  { quiet = false } = {},
): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: quiet ? false : new ConsoleLogger({ json: true }),
  });
  app.disable('x-powered-by');
  app.use(requestId);
  app.enableCors({
    origin: config.WEB_ORIGINS,
    credentials: true,
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
  return app;
}

export function createOpenApi(app: NestExpressApplication): OpenAPIObject {
  const info = new DocumentBuilder()
    .setTitle('Pehlook API')
    .setVersion('1')
    .setOpenAPIVersion('3.1.0')
    .addGlobalResponse({
      status: 'default',
      description: 'Any error',
      content: {
        'application/problem+json': { schema: { $ref: '#/components/schemas/ProblemDto' } },
      },
    })
    .build();
  return cleanupOpenApiDoc(SwaggerModule.createDocument(app, info, { extraModels: [ProblemDto] }));
}
