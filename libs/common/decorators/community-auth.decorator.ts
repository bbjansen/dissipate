// libs/common/decorators/community-auth.decorator.ts
import { Roles } from './roles.decorator';

/**
 * Shorthand: allows any authenticated user (community, analyst, guardian, staff).
 * Use on endpoints that should be accessible to both community and institutional users.
 */
export const CommunityAuth = () => Roles('community', 'analyst', 'guardian', 'staff');
