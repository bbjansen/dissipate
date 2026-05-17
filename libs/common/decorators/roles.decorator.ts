// libs/common/decorators/roles.decorator.ts
import { SetMetadata } from '@nestjs/common';

export type DissipateRole = 'collector' | 'analyst' | 'guardian' | 'staff' | 'enterprise';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: DissipateRole[]) => SetMetadata(ROLES_KEY, roles);
