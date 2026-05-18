// tests/unit/enterprise/taxii.controller.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TaxiiController } from '../../../apps/api/src/app/modules/enterprise/taxii/taxii.controller';

function makeMockRes() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.header = vi.fn().mockReturnValue(res);
  res.send = vi.fn().mockReturnValue(res);
  return res;
}

describe('TaxiiController', () => {
  let controller: TaxiiController;

  beforeEach(() => {
    controller = new TaxiiController();
  });

  it('getObjects returns TAXII bundle with correct Content-Type when accept header is valid', async () => {
    const res = makeMockRes();
    await controller.getObjects(
      'confirmed-campaigns',
      undefined as any,
      '100',
      'application/taxii+json;version=2.1',
      res,
    );
    expect(res.header).toHaveBeenCalledWith('Content-Type', 'application/taxii+json;version=2.1');
    expect(res.send).toHaveBeenCalledWith(expect.objectContaining({ type: 'bundle' }));
  });

  it('getObjects emits application/problem+json when accept header is missing (404-bypass test)', async () => {
    // Passing a wrong accept header causes BadRequestException inside @Res() handler.
    // Since @Res() bypasses GlobalExceptionFilter the controller must handle it manually.
    const res = makeMockRes();
    await controller.getObjects(
      'confirmed-campaigns',
      undefined as any,
      '100',
      'text/html', // wrong accept — triggers BadRequestException
      res,
    );
    expect(res.header).toHaveBeenCalledWith('Content-Type', 'application/problem+json');
    const body = res.send.mock.calls[0][0];
    expect(body.status).toBe(400);
    expect(body.type).toContain('dissipate.io/errors/taxii/400');
    expect(body.instance).toContain('confirmed-campaigns');
  });
});
