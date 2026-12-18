import { Body, Controller, Get, Inject, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, RequirePermissions, type AuthenticatedUser } from '../../common/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from './auth.service';
import * as bcrypt from 'bcryptjs';

@ApiTags('Authentication')
@Controller('api/v1/auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly authService: AuthService,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  @Public()
  @Post('login')
  async login(
    @Body()
    body: {
      email: string;
      password: string;
      tenantSlug?: string;
      mfaCode?: string;
    },
    @Req() req: any
  ) {
    return this.authService.login({
      ...body,
      ipAddress: req.ip,
      userAgent: req.headers?.['user-agent'],
    });
  }

  @ApiBearerAuth()
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    const dbUser = await this.prisma.user.findUnique({
      where: { id: user.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        preferredLanguage: true,
        mfaEnabled: true,
        tenant: {
          select: {
            id: true,
            code: true,
            slug: true,
            name: true,
            primaryDiscipline: true,
            country: true,
            currency: true,
            primaryColor: true,
            accreditationRef: true,
          },
        },
        department: { select: { id: true, code: true, name: true } },
        clientOrg: { select: { id: true, code: true, name: true } },
      },
    });
    return { user: dbUser };
  }

  @ApiBearerAuth()
  @Patch('preferences')
  async updatePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: { preferredLanguage?: string }
  ) {
    const updated = await this.prisma.user.update({
      where: { id: user.userId },
      data: {
        ...(body.preferredLanguage ? { preferredLanguage: body.preferredLanguage } : {}),
      },
      select: { id: true, preferredLanguage: true },
    });
    return { user: updated };
  }

  @ApiBearerAuth()
  @Post('mfa/setup')
  async setupMfa(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.setupMfa(user.userId);
  }

  @ApiBearerAuth()
  @Post('mfa/enable')
  async enableMfa(@CurrentUser() user: AuthenticatedUser, @Body() body: { code: string }) {
    return this.authService.enableMfa(user.userId, body.code);
  }

  @ApiBearerAuth()
  @Post('logout')
  async logout(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.revokeSession(user.sessionJti, user);
  }

  @ApiBearerAuth()
  @RequirePermissions('tenant:manage_staff')
  @Get('staff')
  async listStaff(@CurrentUser() user: AuthenticatedUser) {
    if (!user.tenantId) return { staff: [] };
    const staff = await this.prisma.user.findMany({
      where: { tenantId: user.tenantId },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        preferredLanguage: true,
        mfaEnabled: true,
        isActive: true,
        lastLoginAt: true,
        department: { select: { id: true, code: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { staff };
  }

  @ApiBearerAuth()
  @RequirePermissions('tenant:manage_staff')
  @Post('staff')
  async createStaff(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    body: {
      email: string;
      fullName: string;
      password: string;
      role: string;
      departmentId?: string;
      phone?: string;
      preferredLanguage?: string;
    }
  ) {
    if (!user.tenantId) {
      throw new Error('Tenant context required to create staff.');
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const created = await this.prisma.user.create({
      data: {
        tenantId: user.tenantId,
        departmentId: body.departmentId || null,
        email: body.email.trim().toLowerCase(),
        fullName: body.fullName.trim(),
        phone: body.phone || null,
        role: body.role as any,
        passwordHash,
        preferredLanguage: body.preferredLanguage || 'en',
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        preferredLanguage: true,
      },
    });
    return { staff: created };
  }
}
