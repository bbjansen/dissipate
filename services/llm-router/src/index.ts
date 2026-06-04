import Fastify from 'fastify';
import pino from 'pino';
import { loadConfig } from './config.js';
import { ProviderPool } from './pool/pool.js';
import { registerHealthRoute } from './routes/health.js';
import { registerModelsRoute } from './routes/models.js';
import { registerCompletionsRoute } from './routes/completions.js';
import { initCallLogger, shutdownCallLogger } from './logging/call-logger.js';

export const logger = pino({
  level: process.env['LOG_LEVEL'] ?? 'info',
  transport:
    process.env['NODE_ENV'] !== 'production'
      ? { target: 'pino/file', options: { destination: 1 } }
      : undefined,
});

async function main(): Promise<void> {
  const config = loadConfig();

  initCallLogger(config.databaseUrl);

  const pool = new ProviderPool(config);

  const app = Fastify({ logger: false });

  // Request logging
  app.addHook('onResponse', (request, reply, done) => {
    logger.info(
      {
        method: request.method,
        url: request.url,
        statusCode: reply.statusCode,
        responseTime: Math.round(reply.elapsedTime),
      },
      'request completed'
    );
    done();
  });

  // Register routes
  registerHealthRoute(app, pool);
  registerModelsRoute(app, pool);
  registerCompletionsRoute(app, pool, config);

  // Graceful shutdown
  const shutdown = async (signal: string): Promise<void> => {
    logger.info({ signal }, 'Shutting down');
    await app.close();
    await shutdownCallLogger();
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({ port: config.port, host: '0.0.0.0' });
  logger.info({ port: config.port }, 'LLM Router started');
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start LLM Router');
  process.exit(1);
});
