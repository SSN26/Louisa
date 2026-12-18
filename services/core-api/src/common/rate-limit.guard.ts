import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';

interface Bucket {
  timestamps: number[];
}

@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly buckets = new Map<string, Bucket>();
  private readonly limit = Number(process.env.RATE_LIMIT_MAX || 240);
  private readonly windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000);

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const ip =
      String(req.headers?.['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.ip ||
      '127.0.0.1';
    const key = `${ip}:${req.path}`;
    const now = Date.now();
    const bucket = this.buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < this.windowMs);
    if (bucket.timestamps.length >= this.limit) {
      throw new HttpException('Rate limit exceeded. Please retry shortly.', HttpStatus.TOO_MANY_REQUESTS);
    }
    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);
    return true;
  }
}
