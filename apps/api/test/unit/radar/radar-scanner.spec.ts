import { describe, expect, it, vi } from 'vitest';
import { RadarScanner } from '../../../src/app/modules/radar/radar-scanner';
import type {
  ObservedAccountRow,
  ScanCompletion,
} from '../../../src/app/modules/radar/radar-scan.repository';

function buildRepo(accounts: ObservedAccountRow[]) {
  return {
    createPending: vi.fn(async () => 'scan-1'),
    markInProgress: vi.fn(async () => undefined),
    markComplete: vi.fn(async (_scanId: string, _result: ScanCompletion) => undefined),
    markFailed: vi.fn(async () => undefined),
    findObservedAccounts: vi.fn(async () => accounts),
  };
}

function buildDs() {
  return { query: vi.fn(async () => []) };
}

describe('RadarScanner', () => {
  it('flags only accounts at or above the 0.7 threshold and writes one event each', async () => {
    const repo = buildRepo([
      { platform_author_id: 'clean', automation_score: 0.1, coordination_score: 0.2 },
      { platform_author_id: 'auto', automation_score: 0.85, coordination_score: 0.1 },
      { platform_author_id: 'coord', automation_score: 0.2, coordination_score: 0.7 },
    ]);
    const ds = buildDs();
    const scanner = new RadarScanner(ds as never, repo as never);

    const outcome = await scanner.run('u-1');

    expect(outcome.status).toBe('complete');
    expect(outcome.accounts_scanned).toBe(3);
    expect(outcome.threats_found).toBe(2);
    // one INSERT ... radar_events per flagged account
    expect(ds.query).toHaveBeenCalledTimes(2);
    // markComplete receives the two flagged results
    const results = repo.markComplete.mock.calls[0]![1].results;
    expect(results.map((r: { handle: string }) => r.handle)).toEqual(['auto', 'coord']);
  });

  it('assigns severity from the max score (critical >= 0.9)', async () => {
    const repo = buildRepo([
      { platform_author_id: 'crit', automation_score: 0.95, coordination_score: 0.1 },
    ]);
    const scanner = new RadarScanner(buildDs() as never, repo as never);
    await scanner.run('u-1');
    expect(repo.markComplete.mock.calls[0]![1].results[0]!.severity).toBe('critical');
  });

  it('completes cleanly with 0 scanned when the user has no observed accounts', async () => {
    const repo = buildRepo([]);
    const ds = buildDs();
    const scanner = new RadarScanner(ds as never, repo as never);
    const outcome = await scanner.run('u-1');
    expect(outcome).toMatchObject({ status: 'complete', accounts_scanned: 0, threats_found: 0 });
    expect(ds.query).not.toHaveBeenCalled();
    expect(repo.markComplete).toHaveBeenCalled();
  });

  it('marks the scan failed and returns a failed outcome on error', async () => {
    const repo = buildRepo([]);
    repo.findObservedAccounts.mockRejectedValueOnce(new Error('db down'));
    const scanner = new RadarScanner(buildDs() as never, repo as never);
    const outcome = await scanner.run('u-1');
    expect(outcome.status).toBe('failed');
    expect(repo.markFailed).toHaveBeenCalledWith('scan-1', 'db down');
    expect(repo.markComplete).not.toHaveBeenCalled();
  });

  it('transitions pending -> in_progress -> complete', async () => {
    const repo = buildRepo([]);
    const scanner = new RadarScanner(buildDs() as never, repo as never);
    await scanner.run('u-1');
    expect(repo.createPending).toHaveBeenCalledBefore(repo.markInProgress as never);
    expect(repo.markInProgress).toHaveBeenCalledBefore(repo.markComplete as never);
  });
});
