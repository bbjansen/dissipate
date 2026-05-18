import { SetMetadata } from '@nestjs/common';
import type { AnalystRole } from '../../../../../../../libs/domain/auth/jwt-payload.interface';

export const ROLES_KEY = 'roles';
export const Roles = (...roles: AnalystRole[]) => SetMetadata(ROLES_KEY, roles);
