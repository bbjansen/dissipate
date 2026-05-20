import type { FastifyInstance } from "fastify";
import type { ProviderPool } from "../pool/pool.js";

export function registerModelsRoute(app: FastifyInstance, pool: ProviderPool): void {
  app.get("/v1/models", async (_request, reply) => {
    const models = await pool.listModels();

    return reply.send({
      object: "list",
      data: models.map((id) => ({
        id,
        object: "model",
        created: Math.floor(Date.now() / 1000),
        owned_by: "llm-router",
      })),
    });
  });
}
