import type { FastifyInstance } from 'fastify';
import type { ProviderPool } from '../pool/pool.js';

export function registerHealthRoute(app: FastifyInstance, pool: ProviderPool): void {
  app.get('/health', async (_request, reply) => {
    const status = pool.getStatus();

    const providerStatus: Record<string, string> = {};
    for (const slot of status) {
      providerStatus[`${slot.provider}/${slot.model}`] = slot.state;
    }

    return reply.send({
      status: 'ok',
      service: 'llm-router',
      providers: providerStatus,
    });
  });
}
