import { describe, it, expect } from 'vitest';
import { Test } from '@nestjs/testing';
import { AnalysisPipelineModule } from '../../src/analysis-pipeline.module';

describe('AnalysisPipelineModule', () => {
  it('should compile the module', async () => {
    const module = await Test.createTestingModule({
      imports: [AnalysisPipelineModule],
    }).compile();

    expect(module).toBeDefined();
  });
});
