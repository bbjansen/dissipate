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

  app.enableCors({
    origin: config.CORS_ORIGINS.split(',').map((s: string) => s.trim()),
    credentials: true,
  });

  // listen() first so the Socket.IO server (FanOutEmitter.server) is ready
  // before RMQ messages start arriving via startAllMicroservices().
  await app.listen(config.PORT);
  await app.startAllMicroservices();
}

bootstrap().catch((err) => {
  console.error('Bootstrap failed:', err);
  process.exit(1);
});
