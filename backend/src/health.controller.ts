import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/auth.decorators';
import { PrismaService } from './prisma/prisma.service';
import { RedisService } from './redis/redis.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service health check endpoint' })
  async check() {
    let dbStatus = 'ok';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'unavailable';
    }

    return {
      status: 'ok',
      service: 'voice-assistant-backend',
      timestamp: new Date().toISOString(),
      database: dbStatus,
      redis: this.redis.isReady() ? 'connected' : 'fallback',
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }
}
