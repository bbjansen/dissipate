import { Injectable } from '@nestjs/common';
import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { eq } from 'drizzle-orm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { dashboardUsers } from '../../../../../../infrastructure/database/schema/dashboard-users.schema';

type DashboardUser = typeof dashboardUsers.$inferSelect;

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class AuthAccountRepository extends BaseRepository {
  protected readonly cachePrefix = 'auth-account';

  async findByEmail(email: string): Promise<DashboardUser | null> {
    return this.cached<DashboardUser | null>(`email:${email}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(dashboardUsers)
        .where(eq(dashboardUsers.email, email))
        .limit(1);
      return row ?? null;
    });
  }

  async findById(id: string): Promise<DashboardUser | null> {
    return this.cached<DashboardUser | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      const [row] = await this.db
        .select()
        .from(dashboardUsers)
        .where(eq(dashboardUsers.id, id))
        .limit(1);
      return row ?? null;
    });
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    const [row] = await this.db
      .select({ password_hash: dashboardUsers.password_hash })
      .from(dashboardUsers)
      .where(eq(dashboardUsers.id, userId))
      .limit(1);
    if (!row) return false;

    const parts = row.password_hash.split(':');
    const salt = parts[0]!;
    const hash = parts[1]!;
    const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    return timingSafeEqual(Buffer.from(hash, 'hex'), derivedKey);
  }

  async hashPassword(password: string): Promise<string> {
    const salt = randomBytes(32).toString('hex');
    const derivedKey = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
    return `${salt}:${derivedKey.toString('hex')}`;
  }

  /**
   * Overwrite the stored password hash for a user. Used by the AuthService
   * opportunistic-rehash flow (Finding #11) to upgrade legacy hashes to the
   * OWASP-minimum scrypt parameters on next successful login. Invalidates the
   * id-keyed cache entry so subsequent reads see the updated row.
   */
  async updatePasswordHash(userId: string, newHash: string): Promise<void> {
    await this.db
      .update(dashboardUsers)
      .set({ password_hash: newHash })
      .where(eq(dashboardUsers.id, userId));
    await this.invalidate(`id:${userId}`);
  }
}
