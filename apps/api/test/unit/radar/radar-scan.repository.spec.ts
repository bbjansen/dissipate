import { describe, expect, it, vi } from 'vitest';
import { RadarScanRepository } from '../../../src/app/modules/radar/radar-scan.repository';

function buildDs(queryImpl?: (sql: string, params?: unknown[]) => unknown) {
  const query = vi.fn(async (sql: string, params?: unknown[]) =>
    queryImpl ? queryImpl(sql, params) : []
  );
  const ds = { query };
  return { ds, query };
}

describe('RadarScanRepository', () => {
  it('createPending inserts a pending scan and returns the new scan_id', async () => {
    const { ds, query } = buildDs(() => [{ scan_id: 'scan-1' }]);
    const repo = new RadarScanRepository(ds as never);
    const id = await repo.createPending('u-1');
    expect(id).toBe('scan-1');
    expect(query.mock.calls[0]![0]).toContain("VALUES ($1, 'pending')");
    expect(query.mock.calls[0]![1]).toEqual(['u-1']);
  });

  it('markComplete writes counts + serialized results json', async () => {
    const { ds, query } = buildDs(() => []);
    const repo = new RadarScanRepository(ds as never);
    const results = [
      {
        handle: 'a-1',
        severity: 'high',
        automation_score: 0.8,
        coordination_score: 0.2,
        reason_summary: 'x',
        flagged_at: '2026-01-01T00:00:00.000Z',
      },
    ];
    await repo.markComplete('scan-1', {
      accountsScanned: 10,
      threatsFound: 1,
      durationMs: 42,
      results,
    });
    const [sql, params] = query.mock.calls[0]!;
    expect(sql).toContain("status = 'complete'");
    expect(params).toEqual(['scan-1', 10, 1, 42, JSON.stringify(results)]);
  });

  it('markFailed sets status failed with the error message', async () => {
    const { ds, query } = buildDs(() => []);
    const repo = new RadarScanRepository(ds as never);
    await repo.markFailed('scan-1', 'boom');
    expect(query.mock.calls[0]![0]).toContain("status = 'failed'");
    expect(query.mock.calls[0]![1]).toEqual(['scan-1', 'boom']);
  });

  it('findLatestForUser maps a raw row to typed dates + numbers', async () => {
    const { ds } = buildDs(() => [
      {
        scan_id: 's-1',
        status: 'complete',
        requested_at: '2026-01-01T00:00:00Z',
        started_at: '2026-01-01T00:00:01Z',
        completed_at: '2026-01-01T00:00:02Z',
        accounts_scanned: '20',
        threats_found: '3',
        duration_ms: '15',
      },
    ]);
    const repo = new RadarScanRepository(ds as never);
    const row = await repo.findLatestForUser('u-1');
    expect(row!.accounts_scanned).toBe(20);
    expect(row!.threats_found).toBe(3);
    expect(row!.started_at).toBeInstanceOf(Date);
  });

  it('findLatestForUser returns null when there are no scans', async () => {
    const { ds } = buildDs(() => []);
    const repo = new RadarScanRepository(ds as never);
    expect(await repo.findLatestForUser('u-1')).toBeNull();
  });

  it('findHistoryForUser falls back to requested_at when started_at is null', async () => {
    const { ds } = buildDs(() => [
      {
        scan_id: 's-1',
        status: 'pending',
        requested_at: '2026-01-01T00:00:00Z',
        started_at: null,
        completed_at: null,
        accounts_scanned: '0',
        threats_found: '0',
        duration_ms: '0',
      },
    ]);
    const repo = new RadarScanRepository(ds as never);
    const rows = await repo.findHistoryForUser('u-1', 50);
    expect(rows[0]!.started_at).toBe('2026-01-01T00:00:00.000Z');
    expect(rows[0]!.accounts_scanned).toBe(0);
  });

  it('findObservedAccounts joins collector observations + watchlist targets', async () => {
    const { ds, query } = buildDs(() => [
      { platform_author_id: 'a-1', automation_score: '0.8', coordination_score: null },
    ]);
    const repo = new RadarScanRepository(ds as never);
    const rows = await repo.findObservedAccounts('u-1');
    expect(rows[0]).toEqual({
      platform_author_id: 'a-1',
      automation_score: 0.8,
      coordination_score: null,
    });
    const sql = query.mock.calls[0]![0];
    expect(sql).toContain('community_users cu ON cu.collector_id = o.first_collector_id');
    expect(sql).toContain('radar_watchlists w');
  });

  it('findPersonalThreats scopes to threat_account events and maps scores', async () => {
    const { ds, query } = buildDs(() => [
      {
        handle: 'a-1',
        severity: 'high',
        automation_score: '0.9',
        coordination_score: '0.1',
        reason_summary: 'r',
        flagged_at: '2026-01-01T00:00:00Z',
      },
    ]);
    const repo = new RadarScanRepository(ds as never);
    const rows = await repo.findPersonalThreats('u-1');
    expect(rows[0]!.handle).toBe('a-1');
    expect(rows[0]!.automation_score).toBe(0.9);
    expect(query.mock.calls[0]![0]).toContain("e.alert_type = 'threat_account'");
    expect(query.mock.calls[0]![1]).toEqual(['u-1']);
  });

  it('findGlobalThreats aggregates by account and forwards the limit', async () => {
    const { ds, query } = buildDs(() => [
      {
        handle: 'a-1',
        severity: 'critical',
        automation_score: '0.99',
        coordination_score: '0.5',
        flag_count: '3',
        flagged_at: '2026-01-01T00:00:00Z',
      },
    ]);
    const repo = new RadarScanRepository(ds as never);
    const rows = await repo.findGlobalThreats(25);
    expect(rows[0]!.severity).toBe('critical');
    expect(rows[0]!.reason_summary).toBeNull();
    expect(query.mock.calls[0]![0]).toContain('COUNT(DISTINCT e.user_id)');
    expect(query.mock.calls[0]![1]).toEqual([25]);
  });

  it('countObservedAccounts returns the numeric distinct count', async () => {
    const { ds } = buildDs(() => [{ observed_count: '42' }]);
    const repo = new RadarScanRepository(ds as never);
    expect(await repo.countObservedAccounts('u-1')).toBe(42);
  });

  it('exposes the threat threshold as 0.7', () => {
    expect(RadarScanRepository.threatThreshold).toBe(0.7);
  });
});
