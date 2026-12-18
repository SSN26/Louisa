import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Permission } from '@louisa/shared';

export const PUBLIC_ROUTE_KEY = 'isPublic';
export const REQUIRED_PERMISSIONS_KEY = 'requiredPermissions';

export const Public = () => SetMetadata(PUBLIC_ROUTE_KEY, true);
export const RequirePermissions = (...permissions: Permission[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export interface AuthenticatedUser {
  userId: string;
  tenantId: string | null;
  departmentId: string | null;
  clientOrgId: string | null;
  email: string;
  fullName: string;
  role: string;
  preferredLanguage: string;
  sessionJti: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser => {
    const req = ctx.switchToHttp().getRequest();
    return req.user;
  }
);
