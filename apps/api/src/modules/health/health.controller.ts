import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { API_EXAMPLES } from '../../common/swagger/examples';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness probe' })
  @ApiResponse({ status: 200, description: 'Process is alive', schema: { example: API_EXAMPLES.healthLive } })
  liveness() {
    return this.healthService.getLiveness();
  }

  @Public()
  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe checking PostgreSQL connectivity' })
  @ApiResponse({ status: 200, description: 'Service is ready', schema: { example: API_EXAMPLES.healthReady } })
  @ApiResponse({
    status: 503,
    description: 'Service dependency unavailable',
    schema: { example: API_EXAMPLES.healthNotReady },
  })
  async readiness(@Res({ passthrough: true }) res: Response) {
    const result = await this.healthService.getReadiness();
    if (result.status !== 'ready') {
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return result;
  }
}
