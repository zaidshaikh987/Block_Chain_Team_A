import { Injectable } from '@nestjs/common';
import { AppConfigService } from '../../config/app-config.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
  ) {}

  getLiveness() {
    return {
      status: 'ok',
      service: 'supply-chain-api',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  async getReadiness() {
    let dbOk = false;
    let dbError: string | null = null;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch (err: unknown) {
      dbError = err instanceof Error ? err.message : String(err);
    }

    return {
      status: dbOk ? 'ready' : 'not_ready',
      database: dbOk ? 'up' : 'down',
      databaseError: dbError,
      chainMode: this.config.chainMode,
      workflowMode: this.config.workflowMode,
      timestamp: new Date().toISOString(),
    };
  }
}
