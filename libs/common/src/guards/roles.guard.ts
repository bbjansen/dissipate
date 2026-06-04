// libs/common/guards/roles.guard.ts
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DissipateRole, ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<DissipateRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const role = this.resolveRole(request);
    if (!role) throw new UnauthorizedException('Not authenticated');
    if (!requiredRoles.includes(role)) {
      throw new ForbiddenException(`Role '${role}' is not permitted for this resource`);
    }
    return true;
  }

  private resolveRole(request: any): DissipateRole | null {
    if (request.user?.role) return request.user.role as DissipateRole;
    if (request.enterprisePayload) return 'enterprise';
    if (request.collectorPayload) return 'collector';
    return null;
  }
}
