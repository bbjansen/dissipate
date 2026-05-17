import { Module } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';
import { FedRecoverMonitor } from './fed-recover.monitor';

@Module({
  providers: [FedRecoverService, FedRecoverMonitor],
  exports: [FedRecoverService, FedRecoverMonitor],
})
export class FedRecoverModule {}
