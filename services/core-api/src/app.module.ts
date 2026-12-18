import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PrismaService } from './prisma/prisma.service';
import { JwtRbacGuard } from './common/auth.guard';
import { AuditService } from './common/audit.service';
import { RateLimitGuard } from './common/rate-limit.guard';
import { AuthService } from './modules/auth/auth.service';
import { AuthController } from './modules/auth/auth.controller';
import { SaasController } from './modules/saas/saas.controller';
import { NotificationsService } from './modules/notifications/notifications.service';
import { NotificationsController } from './modules/notifications/notifications.controller';
import { LimsService } from './modules/lims/lims.service';
import { LimsController } from './modules/lims/lims.controller';
import { ReportsService } from './modules/reports/reports.service';
import { ReportsController } from './modules/reports/reports.controller';
import { QmsController } from './modules/qms/qms.controller';
import { FinanceController } from './modules/finance/finance.controller';
import { CeoController } from './modules/ceo/ceo.controller';
import { ClientPortalController } from './modules/client-portal/client-portal.controller';
import { AiBridgeController } from './modules/ai-bridge/ai-bridge.controller';
import { EventsGateway } from './modules/realtime/events.gateway';
import { HealthController } from './health.controller';

@Module({
  controllers: [
    HealthController,
    AuthController,
    SaasController,
    NotificationsController,
    LimsController,
    ReportsController,
    QmsController,
    FinanceController,
    CeoController,
    ClientPortalController,
    AiBridgeController,
  ],
  providers: [
    PrismaService,
    AuditService,
    AuthService,
    NotificationsService,
    LimsService,
    ReportsService,
    CeoController,
    EventsGateway,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: JwtRbacGuard },
  ],
})
export class AppModule {}
