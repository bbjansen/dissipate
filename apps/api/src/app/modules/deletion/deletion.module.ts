import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeletionAudit } from '@dissipate/infrastructure/database/entities/deletion-audit.entity';
import { DeletionController } from './controllers/deletion.controller';
import { DeletionCascadeExecutor } from './cascade/deletion-cascade.executor';
import { DeletionPublisher } from './publishers/deletion.publisher';
import { DeletionAuditRepository } from './repositories/deletion-audit.repository';
import { CollectorAuthModule } from '../collector-auth/collector-auth.module';

@Module({
  imports: [TypeOrmModule.forFeature([DeletionAudit]), CollectorAuthModule],
  controllers: [DeletionController],
  providers: [DeletionCascadeExecutor, DeletionPublisher, DeletionAuditRepository],
})
export class DeletionModule {}
