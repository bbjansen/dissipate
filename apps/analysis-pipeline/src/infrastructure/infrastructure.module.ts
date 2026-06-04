import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../database.module';

@Global()
@Module({
  imports: [DatabaseModule],
  exports: [DatabaseModule],
})
export class InfrastructureModule {}
