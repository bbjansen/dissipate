import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RadarController } from '../../../src/app/modules/radar/radar.controller';

const watchlistRepo = {} as never;
const eventRepo = {} as never;

const scanRepo = {
  findLatestForUser: vi.fn(),
  findHistoryForUser: vi.fn(),
  findPersonalThreats: vi.fn(),
  findGlobalThreats: vi.fn(),
};
const scanner = { run: vi.fn() };
const networkReadModel = { getNetworkState: vi.fn() };

const req = { user: { sub: 'u-1' } };

describe('RadarController (scanning routes)', () => {
  let controller: RadarController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new RadarController(
      watchlistRepo,
      eventRepo,
      scanRepo as never,
      scanner as never,
      networkReadModel as never
    );
  });

  it('GET /scans/current returns idle status when the user has no scans', async () => {
    scanRepo.findLatestForUser.mockResolvedValue(null);
    const res = await controller.getCurrentScan(req);
    expect(res).toEqual({
      status: 'idle',
      requested_at: null,
      completed_at: null,
      accounts_discovered: null,
      flagged_accounts: null,
    });
    expect(scanRepo.findLatestForUser).toHaveBeenCalledWith('u-1');
  });

  it('GET /scans/current maps the latest scan row to the status shape', async () => {
    scanRepo.findLatestForUser.mockResolvedValue({
      scan_id: 's-1',
      status: 'complete',
      requested_at: new Date('2026-01-01T00:00:00Z'),
      completed_at: new Date('2026-01-01T00:00:02Z'),
      accounts_scanned: 20,
      threats_found: 3,
      duration_ms: 15,
    });
    const res = await controller.getCurrentScan(req);
    expect(res.status).toBe('complete');
    expect(res.accounts_discovered).toBe(20);
    expect(res.flagged_accounts).toBe(3);
    expect(res.requested_at).toBe('2026-01-01T00:00:00.000Z');
  });

  it('GET /scans returns the report array with the default limit', async () => {
    const report = [
      { scan_id: 's-1', started_at: 'x', accounts_scanned: 5, threats_found: 1, duration_ms: 9 },
    ];
    scanRepo.findHistoryForUser.mockResolvedValue(report);
    const res = await controller.getScanReport(req, {});
    expect(res).toBe(report);
    expect(scanRepo.findHistoryForUser).toHaveBeenCalledWith('u-1', 50);
  });

  it('GET /scans honours an explicit limit', async () => {
    scanRepo.findHistoryForUser.mockResolvedValue([]);
    await controller.getScanReport(req, { limit: 10 });
    expect(scanRepo.findHistoryForUser).toHaveBeenCalledWith('u-1', 10);
  });

  it('POST /scans runs the scanner and returns the resulting status', async () => {
    scanner.run.mockResolvedValue({
      scan_id: 's-1',
      status: 'complete',
      accounts_scanned: 12,
      threats_found: 2,
      duration_ms: 30,
    });
    const res = await controller.requestScan(req);
    expect(scanner.run).toHaveBeenCalledWith('u-1');
    expect(res.status).toBe('complete');
    expect(res.accounts_discovered).toBe(12);
    expect(res.flagged_accounts).toBe(2);
  });

  it('GET /threats wraps personal flagged accounts in { accounts }', async () => {
    const accounts = [
      {
        handle: 'a-1',
        severity: 'high',
        automation_score: 0.8,
        coordination_score: 0.1,
        reason_summary: 'r',
        flagged_at: '2026-01-01T00:00:00.000Z',
      },
    ];
    scanRepo.findPersonalThreats.mockResolvedValue(accounts);
    const res = await controller.getThreats(req);
    expect(res).toEqual({ accounts });
    expect(scanRepo.findPersonalThreats).toHaveBeenCalledWith('u-1');
  });

  it('GET /threats/global returns aggregated accounts without a user scope', async () => {
    scanRepo.findGlobalThreats.mockResolvedValue([]);
    const res = await controller.getGlobalThreats();
    expect(res).toEqual({ accounts: [] });
    expect(scanRepo.findGlobalThreats).toHaveBeenCalledWith(100);
  });

  it('GET /network delegates to the network read model', async () => {
    const state = { scanned_count: 5, flagged_count: 1 };
    networkReadModel.getNetworkState.mockResolvedValue(state);
    const res = await controller.getNetwork(req);
    expect(res).toBe(state);
    expect(networkReadModel.getNetworkState).toHaveBeenCalledWith('u-1');
  });
});
