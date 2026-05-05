import { Module } from '@nestjs/common';
import { HealthController } from './controllers/health.controller';
import { DashboardController } from './controllers/dashboard.controller';
import { ResourcesController } from './controllers/resources.controller';
import { UploadsController } from './controllers/uploads.controller';
import { DashboardService } from './services/dashboard.service';
import { ResourcesService } from './services/resources.service';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [HealthController, DashboardController, ResourcesController, UploadsController],
  providers: [DashboardService, ResourcesService]
})
export class AppModule {}
