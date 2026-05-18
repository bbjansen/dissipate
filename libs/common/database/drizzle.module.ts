import { Module, DynamicModule, Global } from '@nestjs/common';
import { DRIZZLE_CONNECTION } from '../../../infrastructure/database/tokens';

export interface DrizzleModuleOptions {
  useFactory: (...args: any[]) => any | Promise<any>;
  inject?: any[];
}

@Global()
@Module({})
export class DrizzleModule {
  static forRoot(options: DrizzleModuleOptions): DynamicModule {
    return {
      module: DrizzleModule,
      global: true,
      providers: [
        {
          provide: DRIZZLE_CONNECTION,
          useFactory: options.useFactory,
          inject: options.inject ?? [],
        },
      ],
      exports: [DRIZZLE_CONNECTION],
    };
  }
}
