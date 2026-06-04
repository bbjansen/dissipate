import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { Module } from '@nestjs/common';
import { RabbitmqPublisher } from '@dissipate/common/rabbitmq/rabbitmq.publisher';
import { RabbitmqConsumer } from '@dissipate/common/rabbitmq/rabbitmq.consumer';
import { AnalysisPipelineModule } from '../../src/analysis-pipeline.module';
import { TopologyModule } from '../../src/topology/topology.module';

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

@Module({})
class TopologyModuleStub {}

describe('AnalysisPipelineModule', () => {
  it('should compile the module', async () => {
    const module = await Test.createTestingModule({
      imports: [AnalysisPipelineModule],
    })
      .overrideModule(TopologyModule)
      .useModule(TopologyModuleStub)
      .overrideProvider(RabbitmqPublisher)
      .useValue(mockPublisher)
      .overrideProvider(RabbitmqConsumer)
      .useValue(mockConsumer)
      .compile();

    expect(module).toBeDefined();
  });
});
