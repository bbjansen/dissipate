import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { loadAndValidateConfig } from './config/gateway.config';

function parseAmqpUrl(url: string) {
  const u = new URL(url);
  return {
    protocol: u.protocol.replace(':', '') as 'amqp' | 'amqps',
    hostname: u.hostname,
    port: u.port ? parseInt(u.port, 10) : 5672,
    username: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    vhost: decodeURIComponent(u.pathname.slice(1)) || '/',
    // RabbitMQ 4 requires frame_max >= 8192; 0 lets the broker negotiate
    frameMax: 0,
  };
}

async function bootstrap() {
  const config = loadAndValidateConfig();

  const app = await NestFactory.create(AppModule);

  // Connect the RabbitMQ microservice transport
  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [parseAmqpUrl(config.RABBITMQ_URL)],
      queue: 'q.alert.push',
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange':    'dlq.quarantine',
          'x-dead-letter-routing-key': 'q.alert.push.dead',
          'x-message-ttl':             86_400_000,
          'x-delivery-limit':          3,
          'x-queue-type':              'quorum',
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
