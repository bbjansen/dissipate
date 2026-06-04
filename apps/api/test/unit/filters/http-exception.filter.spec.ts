// tests/unit/filters/http-exception.filter.spec.ts
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HttpException, HttpStatus, NotFoundException } from '@nestjs/common';
import { GlobalExceptionFilter } from '@dissipate/common/filters/http-exception.filter';

function makeHost(url = '/v1/test') {
  const send = vi.fn();
  const header = vi.fn().mockReturnThis();
  const status = vi.fn().mockReturnThis();
  const response = { status, header, send };
  const request = { headers: {}, url };
  return {
    send,
    header,
    status,
    response,
    request,
    host: {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => request,
      }),
    } as any,
  };
}

describe('GlobalExceptionFilter', () => {
  let filter: GlobalExceptionFilter;
  const mockLogger = { error: vi.fn(), warn: vi.fn() };
  const mockConfig = { get: vi.fn().mockReturnValue('production') };

  beforeEach(() => {
    vi.clearAllMocks();
    filter = new GlobalExceptionFilter(mockLogger as any, mockConfig as any);
  });

  it('maps HttpException to RFC 9457 Problem Detail', () => {
    const { host, send, status, header } = makeHost();
    filter.catch(new NotFoundException('Campaign not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(header).toHaveBeenCalledWith('Content-Type', 'application/problem+json');
    const body = send.mock.calls[0]![0];
    expect(body).toMatchObject({
      type: expect.stringContaining('urn:dissipate:error:'),
      title: expect.any(String),
      status: 404,
      detail: expect.any(String),
      instance: '/v1/test',
      traceCode: expect.stringMatching(/^ERR_/),
      requestId: expect.any(String),
      timestamp: expect.any(String),
    });
  });

  it('maps unknown errors to 500 without internal details in production', () => {
    const { host, send, status } = makeHost();
    filter.catch(new Error('DB connection lost'), host);

    expect(status).toHaveBeenCalledWith(500);
    const body = send.mock.calls[0]![0];
    expect(body.status).toBe(500);
    expect(body.debugInformation).toBeNull(); // production — no stack trace
    expect(body.detail).toBe('An unexpected error occurred'); // no internal details
  });

  it('includes debugInformation in non-production env', () => {
    mockConfig.get.mockReturnValue('development');
    filter = new GlobalExceptionFilter(mockLogger as any, mockConfig as any);
    const { host, send } = makeHost();
    filter.catch(new Error('debug error'), host);
    const body = send.mock.calls[0]![0];
    expect(body.debugInformation).not.toBeNull();
  });

  it('uses X-Request-ID header when present', () => {
    const { host, send, request } = makeHost();
    (request as any).headers['x-request-id'] = 'req-abc-123';
    filter.catch(new NotFoundException('Not found'), host);
    const body = send.mock.calls[0]![0];
    expect(body.requestId).toBe('req-abc-123');
  });

  it('generates URN type from error code', () => {
    const { host, send } = makeHost();
    filter.catch(new HttpException('Conflict', HttpStatus.CONFLICT), host);
    const body = send.mock.calls[0]![0];
    expect(body.type).toMatch(/^urn:dissipate:error:/);
  });
});
