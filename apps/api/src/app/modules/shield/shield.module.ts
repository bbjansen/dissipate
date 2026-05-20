import { Module } from '@nestjs/common';
import { RadarModule } from '../radar/radar.module';
import { ShieldController } from './shield.controller';
import { ShieldAuditRepository } from './shield-audit.repository';

@Module({
  imports: [RadarModule],
  controllers: [ShieldController],
  providers: [ShieldAuditRepository],
})
export class ShieldModule {}
