import { Global, Module } from '@nestjs/common';
import { MessageSigner } from './message.signer.js';
import { RabbitmqConnectionManager } from './rabbitmq-connection.manager.js';
import { RabbitmqConsumer } from './rabbitmq.consumer.js';
import { RabbitmqPublisher } from './rabbitmq.publisher.js';
import { RabbitmqSigningKeyLoader } from './rabbitmq-signing-key.loader.js';
import { RabbitmqUrlResolver } from './rabbitmq-url.resolver.js';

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
