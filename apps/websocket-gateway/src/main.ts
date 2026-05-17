import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { loadAndValidateConfig } from './config/gateway.config';

async function bootstrap() {
  const config = loadAndValidateConfig();

  const app = await NestFactory.create(AppModule);

  // Connect the RabbitMQ microservice transport
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [config.RABBITMQ_URL],
      queue: 'q.alert.push',
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': 'alerts.dlx',
          'x-max-delivery-count': 3,
        },
      },
      prefetchCount: 10,
      noAck: false,
    },
  });

  // Redis adapter is attached inside ScorePushbackGateway.afterInit() — no adapter
  // call needed here. afterInit fires after app.listen() when this.server is ready.
  await app.startAllMicroservices();
  await app.listen(config.PORT);
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
