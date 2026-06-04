import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ModelSnapshot } from '@dissipate/infrastructure/database/entities/model-snapshot.entity';
import { FedRecoverService } from './fed-recover.service';
import { FedRecoverMonitor } from './fed-recover.monitor';
import { FedRecoverRepo } from './fed-recover-repo';
import { FED_RECOVER_REPO } from './fed-recover-repo.token';
import { FedRecoverAmqpAdapter } from './fed-recover-amqp.adapter';
import { FED_RECOVER_AMQP } from './fed-recover-amqp.token';

@Module({
  imports: [TypeOrmModule.forFeature([ModelSnapshot])],
  providers: [
    { provide: FED_RECOVER_REPO, useClass: FedRecoverRepo },
    { provide: FED_RECOVER_AMQP, useClass: FedRecoverAmqpAdapter },
    FedRecoverService,
    FedRecoverMonitor,
  ],
  exports: [FedRecoverService, FedRecoverMonitor],
})
export class FedRecoverModule {}
