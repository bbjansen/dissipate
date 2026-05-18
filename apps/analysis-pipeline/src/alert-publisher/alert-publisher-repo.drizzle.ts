import { Injectable, Inject } from '@nestjs/common';
import { eq, and } from 'drizzle-orm';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DRIZZLE_CONNECTION } from '../../../../infrastructure/database/tokens';
import { collectors } from '../../../../infrastructure/database/schema/collectors.schema';
import { alerts } from '../../../../infrastructure/database/schema/alerts.schema';
import type { AlertPublisherRepository, PersistAlertInput } from './alert-publisher.worker';

@Injectable()
export class AlertPublisherRepoDrizzle implements AlertPublisherRepository {
  constructor(
    @Inject(DRIZZLE_CONNECTION) private readonly db: NodePgDatabase,
  ) {}

  async getSocketRoomForCollector(entityId: string): Promise<string | null> {
    const rows = await this.db
      .select({ collector_id: collectors.collector_id })
      .from(collectors)
      .where(and(eq(collectors.collector_id, entityId), eq(collectors.active, true)))
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    return `room:${rows[0].collector_id}`;
  }

  async persistAlert(input: PersistAlertInput): Promise<void> {
    await this.db.insert(alerts).values({
      type: input.type,
      severity: input.severity,
      title: input.title,
      body: input.body,
      account_id: input.account_id,
      campaign_id: input.campaign_id,
    });
  }
}
