import { Injectable, Inject } from '@nestjs/common';
import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../../../infrastructure/database/tokens';
import { dashboardUsers } from '../../../../../../infrastructure/database/schema/dashboard-users.schema';

type DashboardUser = typeof dashboardUsers.$inferSelect;

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

@Injectable()
export class AuthAccountRepository {
  constructor(@Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase) {}

  async findByEmail(email: string): Promise<DashboardUser | null> {
    const [row] = await this.db
      .select()
      .from(dashboardUsers)
      .where(eq(dashboardUsers.email, email))
      .limit(1);
    return row ?? null;
  }

  async findById(id: string): Promise<DashboardUser | null> {
    const [row] = await this.db
      .select()
      .from(dashboardUsers)
      .where(eq(dashboardUsers.id, id))
      .limit(1);
    return row ?? null;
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
}
