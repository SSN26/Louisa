import { Body, Controller, Get, Inject, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('api/v1/notifications')
export class NotificationsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { logs: [] };
    const logs = await this.prisma.notificationLog.findMany({
      where: {
        tenantId: user.tenantId,
        ...(user.role === 'CLIENT' ? { userId: user.userId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return { logs };
  }

  @Get('preferences')
  async getPreferences(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { preference: null };
    const preference = await this.prisma.notificationPreference.findUnique({
      where: { tenantId_userId: { tenantId: user.tenantId, userId: user.userId } },
    });
    return { preference };
  }

  @Put('preferences')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      emailEnabled?: boolean;
      smsEnabled?: boolean;
      whatsappEnabled?: boolean;
      inAppEnabled?: boolean;
    }
  ) {
    if (!user.tenantId) throw new Error('Tenant required');
    const preference = await this.prisma.notificationPreference.upsert({
      where: { tenantId_userId: { tenantId: user.tenantId, userId: user.userId } },
      update: body,
      create: {
        tenantId: user.tenantId,
        userId: user.userId,
        emailEnabled: body.emailEnabled ?? true,
        smsEnabled: body.smsEnabled ?? false,
        whatsappEnabled: body.whatsappEnabled ?? false,
        inAppEnabled: body.inAppEnabled ?? true,
      },
    });
    return { preference };
  }
}
