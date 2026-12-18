import { Controller, Get } from '@nestjs/common';
import { Public } from './common/auth.decorators';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  check() {
    return {
      status: 'ok',
      service: 'louisa-core-api',
      timestamp: new Date().toISOString(),
    };
  }
}
