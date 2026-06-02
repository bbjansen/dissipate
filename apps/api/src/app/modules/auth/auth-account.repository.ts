import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { scrypt, randomBytes, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { DashboardUser } from '@dissipate/infrastructure/database/entities/dashboard-user.entity';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;
const CACHE_TTL_MS = 60_000; // 60 seconds

@Injectable()
export class AuthAccountRepository extends BaseRepository {
  protected readonly cachePrefix = 'auth-account';

  constructor(
    @InjectRepository(DashboardUser) private readonly repo: Repository<DashboardUser>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async findByEmail(email: string): Promise<DashboardUser | null> {
    return this.cached<DashboardUser | null>(`email:${email}`, CACHE_TTL_MS, async () => {
      return this.repo.findOne({ where: { email } });
    });
  }

  async findById(id: string): Promise<DashboardUser | null> {
    return this.cached<DashboardUser | null>(`id:${id}`, CACHE_TTL_MS, async () => {
      return this.repo.findOne({ where: { id } });
    });
  }

  async verifyPassword(userId: string, password: string): Promise<boolean> {
    const row = await this.repo.findOne({
      where: { id: userId },
      select: ['password_hash'],
    });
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
    await this.repo.update({ id: userId }, { password_hash: newHash });
    await this.invalidate(`id:${userId}`);
  }
}
