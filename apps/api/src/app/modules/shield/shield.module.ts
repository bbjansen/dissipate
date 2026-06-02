import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ShieldAuditEvent } from '@dissipate/infrastructure/database/entities/shield-audit-event.entity';
import { RadarModule } from '../radar/radar.module';
import { ShieldController } from './shield.controller';
import { ShieldAuditRepository } from './shield-audit.repository';

@Module({
  imports: [TypeOrmModule.forFeature([ShieldAuditEvent]), RadarModule],
  controllers: [ShieldController],
  providers: [ShieldAuditRepository],
})
export class ShieldModule {}
