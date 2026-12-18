import {
  BadRequestException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'crypto';
import * as jwt from 'jsonwebtoken';
import { authenticator } from 'otplib';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import { getJwtSecret } from '../../common/auth.guard';
import type { AuthenticatedUser } from '../../common/auth.decorators';

@Injectable()
export class AuthService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditService) private readonly audit: AuditService
  ) {}

  async login(params: {
    email: string;
    password: string;
    tenantSlug?: string;
    mfaCode?: string;
    ipAddress?: string;
    userAgent?: string;
  }) {
    const email = String(params.email || '').trim().toLowerCase();
    if (!email || !params.password) {
      throw new BadRequestException('Email and password are required.');
    }

    let tenantIdFilter: string | undefined;
    if (params.tenantSlug) {
      const tenant = await this.prisma.tenant.findUnique({
        where: { slug: params.tenantSlug.trim().toLowerCase() },
      });
      if (!tenant || !tenant.isActive) {
        throw new UnauthorizedException('Laboratory workspace not found or inactive.');
      }
      tenantIdFilter = tenant.id;
    }

    const candidates = await this.prisma.user.findMany({
      where: {
        email,
        ...(tenantIdFilter ? { tenantId: tenantIdFilter } : {}),
        isActive: true,
      },
      include: { tenant: true, department: true, clientOrg: true },
    });

    const user = candidates[0];
    if (!user) {
      throw new UnauthorizedException('Invalid credentials.');
    }

    const passwordValid = await bcrypt.compare(params.password, user.passwordHash);
    if (!passwordValid) {
      await this.audit.log({
        tenantId: user.tenantId,
        userId: user.id,
        userEmail: user.email,
        userRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        resource: 'UserSession',
        ipAddress: params.ipAddress,
      });
      throw new UnauthorizedException('Invalid credentials.');
    }

    if (user.mfaEnabled) {
      if (!params.mfaCode) {
        return {
          mfaRequired: true,
          message: 'Multi-factor authentication code required.',
        };
      }
      const verified = authenticator.verify({
        token: String(params.mfaCode).trim(),
        secret: String(user.mfaSecret || ''),
      });
      if (!verified) {
        throw new UnauthorizedException('Invalid MFA verification code.');
      }
    }

    const jti = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenJti: jti,
        expiresAt,
        ipAddress: params.ipAddress || '127.0.0.1',
        userAgent: params.userAgent || 'unknown',
      },
    });

    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    const payload: AuthenticatedUser = {
      userId: user.id,
      tenantId: user.tenantId,
      departmentId: user.departmentId,
      clientOrgId: user.clientOrgId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      preferredLanguage: user.preferredLanguage,
      sessionJti: jti,
    };

    const accessToken = jwt.sign(payload, getJwtSecret(), { expiresIn: '7d' });

    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.id,
      userEmail: user.email,
      userRole: user.role,
      action: 'AUTH_LOGIN_SUCCESS',
      resource: 'UserSession',
      resourceId: jti,
      ipAddress: params.ipAddress,
    });

    return {
      mfaRequired: false,
      accessToken,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        preferredLanguage: user.preferredLanguage,
        mfaEnabled: user.mfaEnabled,
        tenant: user.tenant
          ? {
              id: user.tenant.id,
              code: user.tenant.code,
              slug: user.tenant.slug,
              name: user.tenant.name,
              primaryDiscipline: user.tenant.primaryDiscipline,
              primaryColor: user.tenant.primaryColor,
              currency: user.tenant.currency,
            }
          : null,
        department: user.department
          ? { id: user.department.id, code: user.department.code, name: user.department.name }
          : null,
        clientOrg: user.clientOrg
          ? { id: user.clientOrg.id, code: user.clientOrg.code, name: user.clientOrg.name }
          : null,
      },
    };
  }

  async setupMfa(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('User not found.');
    const secret = authenticator.generateSecret();
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaSecret: secret },
    });
    const otpauthUrl = authenticator.keyuri(user.email, 'Louisa AI Lab Platform', secret);
    return { secret, otpauthUrl };
  }

  async enableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.mfaSecret) {
      throw new BadRequestException('MFA setup has not been initiated.');
    }
    const valid = authenticator.verify({ token: String(code).trim(), secret: user.mfaSecret });
    if (!valid) {
      throw new BadRequestException('Invalid verification code.');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    return { mfaEnabled: true };
  }

  async revokeSession(sessionJti: string, user: AuthenticatedUser) {
    await this.prisma.userSession.updateMany({
      where: { tokenJti: sessionJti, userId: user.userId },
      data: { revokedAt: new Date() },
    });
    await this.audit.log({
      tenantId: user.tenantId,
      userId: user.userId,
      userEmail: user.email,
      userRole: user.role,
      action: 'AUTH_LOGOUT',
      resource: 'UserSession',
      resourceId: sessionJti,
    });
    return { loggedOut: true };
  }
}
