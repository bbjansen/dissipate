import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Account } from '@dissipate/persistence/database/entities/account.entity';
import { Observation } from '@dissipate/persistence/database/entities/observation.entity';
import { Edge } from '@dissipate/persistence/database/entities/edge.entity';
import { AccountScoreSnapshot } from '@dissipate/persistence/database/entities/account-score-snapshot.entity';
import { Campaign } from '@dissipate/persistence/database/entities/campaign.entity';
import { CampaignObservation } from '@dissipate/persistence/database/entities/campaign-observation.entity';
import { AccountsController } from './accounts.controller';
import { AccountsRepository } from './accounts.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Account,
      Observation,
      Edge,
      AccountScoreSnapshot,
      Campaign,
      CampaignObservation,
    ]),
  ],
  controllers: [AccountsController],
  providers: [AccountsRepository],
})
export class AccountsModule {}
