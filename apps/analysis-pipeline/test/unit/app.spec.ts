import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { Global, Module } from '@nestjs/common';
import { getDataSourceToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { RabbitmqConsumer } from '@dissipate/common/rabbitmq/rabbitmq.consumer';
import { Alert } from '@dissipate/persistence/database/entities/alert.entity';
import { Collector } from '@dissipate/persistence/database/entities/collector.entity';
import { ModelSnapshot } from '@dissipate/persistence/database/entities/model-snapshot.entity';
import { AnalysisPipelineModule } from '../../src/analysis-pipeline.module';
import { TopologyModule } from '../../src/topology/topology.module';
import { InfrastructureModule } from '../../src/infrastructure/infrastructure.module';

const mockPublisher = {
  publishToExchange: vi.fn(),
  publish: vi.fn(),
  assertExchange: vi.fn(),
  assertQueue: vi.fn(),
  bindQueue: vi.fn(),
  bindExchange: vi.fn(),
  isConnected: vi.fn().mockReturnValue(true),
};

const mockConsumer = {
  consume: vi.fn(),
  createChannel: vi.fn().mockResolvedValue({ prefetch: vi.fn(), consume: vi.fn(), close: vi.fn() }),
  createConsumerChannel: vi
    .fn()
    .mockResolvedValue({ prefetch: vi.fn(), consume: vi.fn(), close: vi.fn() }),
};

const mockRepo = {
  find: vi.fn().mockResolvedValue([]),
  findOne: vi.fn().mockResolvedValue(null),
  save: vi.fn().mockImplementation(async (entity: unknown) => entity),
  create: vi.fn().mockImplementation((entity: unknown) => entity),
  update: vi.fn().mockResolvedValue({ affected: 0 }),
  delete: vi.fn().mockResolvedValue({ affected: 0 }),
};

// The forFeature() providers TypeOrmModule emits each look up
// `dataSource.entityMetadatas.find(...)` to build a per-entity repository
// factory. Returning a tree-typed metadata is not necessary; any object
// shape `{ target, treeType }` is fine because we route every entity to
// the same `mockRepo` below via `getRepository`.
const mockDataSource = {
  query: vi.fn().mockResolvedValue([]),
  getRepository: vi.fn().mockReturnValue(mockRepo),
  getTreeRepository: vi.fn().mockReturnValue(mockRepo),
  getMongoRepository: vi.fn().mockReturnValue(mockRepo),
  entityMetadatas: [
    { target: Alert, treeType: undefined },
    { target: Collector, treeType: undefined },
    { target: ModelSnapshot, treeType: undefined },
  ],
  options: { type: 'postgres' },
  isInitialized: true,
};

@Module({})
class TopologyModuleStub {}

// Replace the real InfrastructureModule (which boots TypeOrmModule.forRoot
// against a postgres instance) with a stub that publishes a fake
// DataSource under the default getDataSourceToken(). The downstream
// `TypeOrmModule.forFeature([...])` providers in AlertPublisherModule /
// FedRecoverModule resolve their `Repository<Entity>` tokens by calling
// `dataSource.entityMetadatas.find(...) -> dataSource.getRepository(...)`,
// so populating those two fields on the mock is sufficient.
@Global()
@Module({
  providers: [
    { provide: getDataSourceToken(), useValue: mockDataSource },
    { provide: DataSource, useValue: mockDataSource },
  ],
  exports: [getDataSourceToken(), DataSource],
})
class InfrastructureModuleStub {}

describe('AnalysisPipelineModule', () => {
  it('should compile the module', async () => {
    const module = await Test.createTestingModule({
      imports: [AnalysisPipelineModule],
    })
      .overrideModule(TopologyModule)
      .useModule(TopologyModuleStub)
      .overrideModule(InfrastructureModule)
      .useModule(InfrastructureModuleStub)
      .overrideProvider(RabbitmqPublisher)
      .useValue(mockPublisher)
      .overrideProvider(RabbitmqConsumer)
      .useValue(mockConsumer)
      .compile();

    expect(module).toBeDefined();
    await module.close();
  });
});
