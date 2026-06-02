import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../../../infrastructure/src/database/database.module';

@Global()
@Module({
  imports: [DatabaseModule],
})
export class InfrastructureModule {}
