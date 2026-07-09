import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { ReportGeneratorService } from '../../src/app/modules/reports/report-generator.service';
import type { ReportsRepository } from '../../src/app/modules/reports/reports.repository';
import type {
  ReportContent,
  ReportGenerator,
} from '../../src/app/modules/reports/report-content.types';

/** Minimal stub generator with a spy on generate(). */
function makeGenerator(type: string, content: ReportContent): ReportGenerator {
  return {
    type: type as ReportGenerator['type'],
    generate: vi.fn().mockResolvedValue(content),
  };
}

const SAMPLE_CONTENT: ReportContent = {
  title: 'Threat Intelligence Brief — Jul 9, 2026',
  summary: '42 high-threat observations.',
  sections: [
    {
      heading: 'Overview',
      metrics: [{ label: 'High-threat observations', value: 42 }],
    },
    {
      heading: 'Top Narrative Domains',
      table: { columns: ['Domain', 'Count'], rows: [['health', 12]] },
    },
  ],
};

describe('ReportGeneratorService', () => {
  let reports: { saveGeneratedReport: ReturnType<typeof vi.fn> };
  let threatIntel: ReportGenerator;
  let service: ReportGeneratorService;

  beforeEach(() => {
    vi.clearAllMocks();
    reports = {
      saveGeneratedReport: vi.fn().mockImplementation((data) =>
        Promise.resolve({
          id: 'report-uuid',
          title: data.title,
          created_at: new Date('2026-07-09T12:00:00Z'),
        })
      ),
    };
    threatIntel = makeGenerator('threat-intel-brief', SAMPLE_CONTENT);
    const stub = (type: string) => makeGenerator(type, { ...SAMPLE_CONTENT, title: type });

    service = new ReportGeneratorService(reports as unknown as ReportsRepository, [
      threatIntel,
      stub('entity-network'),
      stub('demographic-analysis'),
      stub('network-analysis'),
      stub('compliance-audit'),
    ]);
  });

  it('reports supported types', () => {
    expect(service.isSupported('threat-intel-brief')).toBe(true);
    expect(service.isSupported('nope')).toBe(false);
  });

  it('runs the matching generator and persists a generated_reports row', async () => {
    const result = await service.generate('threat-intel-brief', { days: 7, limit: 5 }, 'user-123');

    expect(threatIntel.generate).toHaveBeenCalledWith({ days: 7, limit: 5 });
    expect(reports.saveGeneratedReport).toHaveBeenCalledTimes(1);

    const saved = reports.saveGeneratedReport.mock.calls[0]![0];
    expect(saved.template).toBe('threat-intel-brief');
    expect(saved.title).toBe(SAMPLE_CONTENT.title);
    expect(saved.generated_by).toBe('user-123');
    // structured sections persisted verbatim on metadata.content
    expect(saved.metadata.content).toEqual(SAMPLE_CONTENT.sections);
    expect(saved.metadata.summary).toBe(SAMPLE_CONTENT.summary);
    expect(saved.metadata.params).toEqual({ days: 7, limit: 5 });

    // HTML is rendered and embeds title, a section, and the requesting user
    expect(saved.html_content).toContain('<!DOCTYPE html>');
    expect(saved.html_content).toContain('Threat Intelligence Brief');
    expect(saved.html_content).toContain('Top Narrative Domains');
    expect(saved.html_content).toContain('user-123');

    expect(result).toEqual({
      id: 'report-uuid',
      type: 'threat-intel-brief',
      title: SAMPLE_CONTENT.title,
      summary: SAMPLE_CONTENT.summary,
      created_at: new Date('2026-07-09T12:00:00Z'),
    });
  });

  it('escapes HTML-unsafe values in rendered content', async () => {
    (threatIntel.generate as ReturnType<typeof vi.fn>).mockResolvedValue({
      ...SAMPLE_CONTENT,
      sections: [
        { heading: 'Overview', table: { columns: ['x'], rows: [['<script>evil</script>']] } },
      ],
    });

    await service.generate('threat-intel-brief', {}, 'user-1');
    const saved = reports.saveGeneratedReport.mock.calls[0]![0];
    expect(saved.html_content).not.toContain('<script>evil');
    expect(saved.html_content).toContain('&lt;script&gt;evil&lt;/script&gt;');
  });

  it('throws BadRequestException for an unknown report type', async () => {
    await expect(service.generate('bogus', {}, 'user-1')).rejects.toBeInstanceOf(
      BadRequestException
    );
    expect(reports.saveGeneratedReport).not.toHaveBeenCalled();
  });
});
