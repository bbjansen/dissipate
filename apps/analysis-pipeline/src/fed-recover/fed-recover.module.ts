import { Module } from '@nestjs/common';
import { FedRecoverService } from './fed-recover.service';
import { FedRecoverMonitor } from './fed-recover.monitor';
import { FedRecoverRepoDrizzle } from './fed-recover-repo.drizzle';
import { FED_RECOVER_REPO } from './fed-recover-repo.token';
import { FedRecoverAmqpAdapter } from './fed-recover-amqp.adapter';
import { FED_RECOVER_AMQP } from './fed-recover-amqp.token';

@Module({
  providers: [
    { provide: FED_RECOVER_REPO, useClass: FedRecoverRepoDrizzle },
    { provide: FED_RECOVER_AMQP, useClass: FedRecoverAmqpAdapter },
    FedRecoverService,
    FedRecoverMonitor,
  ],
  exports: [FedRecoverService, FedRecoverMonitor],
})
export class FedRecoverModule {}
