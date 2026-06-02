import { Global, Module } from '@nestjs/common';
import { DrizzleModule } from '@dissipate/common/database/drizzle.module';

@Global()
@Module({
  imports: [DrizzleModule.forRoot()],
})
export class InfrastructureModule {}
