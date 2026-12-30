import { Controller, Get, Header } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { HealthDto } from './health.schemas.js';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ operationId: 'getHealth', summary: 'Is the service running?' })
  @ApiOkResponse({ type: HealthDto })
  get(): HealthDto {
    return { status: 'ok', time: new Date().toISOString() };
  }
}
