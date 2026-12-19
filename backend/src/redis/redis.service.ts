import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private readonly fallbackStore = new Map<string, { value: string; expiresAt?: number }>();
  private connected = false;

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit() {
    const redisUrl = this.configService.get<string>('REDIS_URL');
    const host = this.configService.get<string>('REDIS_HOST', 'localhost');
    const port = this.configService.get<number>('REDIS_PORT', 6379);
    const password = this.configService.get<string>('REDIS_PASSWORD');

    if (process.env.NODE_ENV === 'test') {
      return;
    }

    try {
      this.client = redisUrl
        ? new Redis(redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true, retryStrategy: () => null })
        : new Redis({ host, port, password: password || undefined, maxRetriesPerRequest: 2, lazyConnect: true, retryStrategy: () => null });

      this.client.on('error', (err) => {
        if (this.connected) {
          this.logger.warn(`Redis connection error: ${err.message}`);
        }
        this.connected = false;
      });

      await this.client.connect();
      this.connected = true;
      this.logger.log('Connected to Redis');
    } catch (err) {
      this.logger.warn(`Redis unavailable (${(err as Error).message}); using in-memory cache fallback.`);
      this.connected = false;
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        this.client.disconnect();
      }
    }
  }

  isReady(): boolean {
    return this.connected && this.client !== null;
  }

  async get(key: string): Promise<string | null> {
    if (this.connected && this.client) {
      return this.client.get(key);
    }
    const entry = this.fallbackStore.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() > entry.expiresAt) {
      this.fallbackStore.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (this.connected && this.client) {
      if (ttlSeconds) {
        await this.client.set(key, value, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, value);
      }
      return;
    }
    this.fallbackStore.set(key, {
      value,
      expiresAt: ttlSeconds ? Date.now() + ttlSeconds * 1000 : undefined,
    });
  }

  async del(key: string): Promise<void> {
    if (this.connected && this.client) {
      await this.client.del(key);
      return;
    }
    this.fallbackStore.delete(key);
  }
}
