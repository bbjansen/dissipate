import { Global, Module } from '@nestjs/common';
import { MessageSigner } from './message.signer';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager';
import { RabbitmqConsumer } from './rabbitmq.consumer';
import { RabbitmqPublisher } from './rabbitmq.publisher';
import { RabbitmqSigningKeyLoader } from './rabbitmq-signing-key.loader';
import { RabbitmqUrlResolver } from './rabbitmq-url.resolver';

@Global()
@Module({
  providers: [
    RabbitmqUrlResolver,
    RabbitmqSigningKeyLoader,
    RabbitmqConnectionManager,
    MessageSigner,
    RabbitmqPublisher,
    RabbitmqConsumer,
  ],
  exports: [RabbitmqPublisher, RabbitmqConsumer],
})
export class RabbitmqModule {}
