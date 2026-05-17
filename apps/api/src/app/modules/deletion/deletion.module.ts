import { Module } from '@nestjs/common';
import { DeletionController } from './controllers/deletion.controller';
import { DeletionCascadeExecutor } from './cascade/deletion-cascade.executor';
import { DeletionPublisher } from './publishers/deletion.publisher';
import { DeletionAuditRepository } from './repositories/deletion-audit.repository';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';

@Module({
  imports: [CollectorAuthModule],
  controllers: [DeletionController],
  providers: [DeletionCascadeExecutor, DeletionPublisher, DeletionAuditRepository],
})
export class DeletionModule {}
