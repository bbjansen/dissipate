// apps/api/src/app/modules/admin/admin.module.ts
import { Module } from '@nestjs/common';
import { DpBudgetController } from './controllers/dp-budget.controller';
import { ObservationModule } from '../observation/observation.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [ObservationModule, AuthModule],
  controllers: [DpBudgetController],
})
export class AdminModule {}
