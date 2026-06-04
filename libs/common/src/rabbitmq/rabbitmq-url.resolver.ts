import { Injectable } from '@nestjs/common';

/**
 * Resolves the AMQP URL the RabbitMQ client should connect to.
 *
 * Mirrors the resolution order used by the Python `shared.config` helper
 * so workers and the publisher agree on the broker target:
 *
 *   1. `RABBITMQ_API_URL`                                  (fully formed URL)
 *   2. `RABBITMQ_API_USER` + `RABBITMQ_API_PASSWORD`       (combined with the
 *      shared host/port/vhost env vars)
 *   3. `RABBITMQ_URL`                                      (legacy admin URL)
 *   4. local default                                       (dev only)
 */
@Injectable()
export class RabbitmqUrlResolver {
  resolve(): string {
    const url = process.env['RABBITMQ_API_URL'];
    if (url) return url;
    const user = process.env['RABBITMQ_API_USER'];
    const pass = process.env['RABBITMQ_API_PASSWORD'];
    if (user && pass) {
      const host = process.env['RABBITMQ_HOST'] ?? 'rabbitmq';
      const port = process.env['RABBITMQ_PORT'] ?? '5672';
      const vhost = process.env['RABBITMQ_VHOST'] ?? 'dissipate';
      return (
        `amqp://${encodeURIComponent(user)}:${encodeURIComponent(pass)}` +
        `@${host}:${port}/${encodeURIComponent(vhost)}`
      );
    }
    return process.env['RABBITMQ_URL'] ?? 'amqp://guest:guest@localhost:5672';
  }
}
