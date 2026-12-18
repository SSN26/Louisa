import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { roleHasPermission, type Permission } from '@louisa/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  AuthenticatedUser,
  PUBLIC_ROUTE_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from './auth.decorators';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('JWT_SECRET must be set and at least 16 characters in production.');
    }
    return 'louisa-dev-only-jwt-secret-change-me';
  }
  return secret;
}

@Injectable()
export class JwtRbacGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(PrismaService) private readonly prisma: PrismaService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const authHeader = String(req.headers?.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      throw new UnauthorizedException('Authentication token required.');
    }

    let decoded: AuthenticatedUser;
    try {
      decoded = jwt.verify(token, getJwtSecret()) as AuthenticatedUser;
    } catch {
      throw new UnauthorizedException('Invalid or expired session token.');
    }

    if (decoded.sessionJti) {
      const session = await this.prisma.userSession.findUnique({
        where: { tokenJti: decoded.sessionJti },
      });
      if (!session || session.revokedAt || session.expiresAt < new Date()) {
        throw new UnauthorizedException('Session has expired or been revoked.');
      }
    }

    const user = await this.prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        tenantId: true,
        departmentId: true,
        clientOrgId: true,
        email: true,
        fullName: true,
        role: true,
        preferredLanguage: true,
        isActive: true,
      },
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or missing.');
    }

    // Strict tenant isolation: non-super-admins cannot override tenantId via headers/query
    const requestedTenantHeader = req.headers?.['x-tenant-id']
      ? String(req.headers['x-tenant-id'])
      : null;
    if (
      user.role !== 'SUPER_ADMIN' &&
      requestedTenantHeader &&
      user.tenantId &&
      requestedTenantHeader !== user.tenantId
    ) {
      throw new ForbiddenException('Cross-tenant access denied.');
    }

    const effectiveTenantId =
      user.role === 'SUPER_ADMIN' && requestedTenantHeader ? requestedTenantHeader : user.tenantId;

    req.user = {
      userId: user.id,
      tenantId: effectiveTenantId,
      departmentId: user.departmentId,
      clientOrgId: user.clientOrgId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      preferredLanguage: user.preferredLanguage,
      sessionJti: decoded.sessionJti,
    } satisfies AuthenticatedUser;

    const requiredPerms =
      this.reflector.getAllAndOverride<Permission[]>(REQUIRED_PERMISSIONS_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) || [];

    for (const perm of requiredPerms) {
      if (!roleHasPermission(user.role, perm)) {
        throw new ForbiddenException(`Insufficient permissions: requires ${perm}.`);
      }
    }

    return true;
  }
}
