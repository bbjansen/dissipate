import { describe, it, expect, vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { Module } from '@nestjs/common';
import { RabbitmqService } from '../../../../libs/common/rabbitmq/rabbitmq.service';
import { AnalysisPipelineModule } from '../../src/analysis-pipeline.module';
import { TopologyModule } from '../../src/topology/topology.module';

const mockRabbitmq = {
  publishToExchange:    vi.fn(),
  createConsumerChannel: vi.fn().mockResolvedValue({ prefetch: vi.fn(), consume: vi.fn(), close: vi.fn() }),
  onModuleInit:         vi.fn(),
  onModuleDestroy:      vi.fn(),
  beforeApplicationShutdown: vi.fn(),
};

@Module({
  providers: [{ provide: RabbitmqService, useValue: mockRabbitmq }],
  exports:   [RabbitmqService],
})
class RabbitmqModuleStub {}

@Module({})
class TopologyModuleStub {}

describe('AnalysisPipelineModule', () => {
  it('should compile the module', async () => {
    const module = await Test.createTestingModule({
      imports: [AnalysisPipelineModule],
    })
      .overrideModule(TopologyModule)
      .useModule(TopologyModuleStub)
      .overrideProvider(RabbitmqService)
      .useValue(mockRabbitmq)
      .compile();

    expect(module).toBeDefined();
  });
});
