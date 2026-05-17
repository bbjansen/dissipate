import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ScorePushbackGateway } from './score-pushback.gateway';
import { FanOutEmitter } from './fan-out.emitter';
import { loadAndValidateConfig } from '../config/gateway.config';

@Module({
  imports: [AuthModule],
  providers: [
    {
      provide: 'GATEWAY_CONFIG',
      useFactory: () => loadAndValidateConfig(),
    },
    ScorePushbackGateway,
    FanOutEmitter,
  ],
  exports: [ScorePushbackGateway],
})
export class GatewayModule {}
