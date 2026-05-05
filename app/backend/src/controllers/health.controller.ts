import { Controller, Get } from '@nestjs/common';

@Controller()
export class HealthController {
  @Get('health')
  health() {
    return {
      ok: true,
      service: 'crm-system-backend',
      timestamp: new Date().toISOString()
    };
  }
}
