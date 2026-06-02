import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BaseRepository } from '@dissipate/common/database/base.repository';
import { CacheService } from '@dissipate/common/cache/cache.service';
import { EventLog as Event } from '@dissipate/infrastructure/database/entities/event-log.entity';

export type NewEvent = Partial<Event>;
export type { Event };

@Injectable()
export class EventRepository extends BaseRepository {
  protected readonly cachePrefix = 'event';

  constructor(
    @InjectRepository(Event) private readonly repo: Repository<Event>,
    @Optional() cache?: CacheService,
  ) {
    super(cache);
  }

  async insert(data: NewEvent): Promise<Event> {
    const entity = this.repo.create(data);
    return this.repo.save(entity);
  }

  async findByPayloadHash(payloadHash: string): Promise<Event | null> {
    return this.repo.findOne({ where: { payload_hash: payloadHash } });
  }
}
