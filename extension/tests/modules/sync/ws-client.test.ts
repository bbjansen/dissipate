import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { WsClient } from '../../../src/modules/sync/ws-client';

// ─── Mock WebSocket ──────────────────────────────────────────────────────────

interface MockWsInstance {
  readyState: number;
  onopen: ((e: Event) => void) | null;
  onmessage: ((e: MessageEvent) => void) | null;
  onclose: ((e: CloseEvent) => void) | null;
  onerror: ((e: Event) => void) | null;
  send: ReturnType<typeof vi.fn>;
  close: ReturnType<typeof vi.fn>;
  /** Trigger onopen */
  simulateOpen: () => void;
  /** Trigger onmessage */
  simulateMessage: (data: unknown) => void;
  /** Trigger onclose */
  simulateClose: (code?: number, reason?: string) => void;
  /** Trigger onerror */
  simulateError: () => void;
}

let mockWsInstances: MockWsInstance[] = [];

class MockWebSocket implements MockWsInstance {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readyState = MockWebSocket.CONNECTING;
  onopen: ((e: Event) => void) | null = null;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: ((e: CloseEvent) => void) | null = null;
  onerror: ((e: Event) => void) | null = null;
  send = vi.fn();
  close = vi.fn((_code?: number, _reason?: string) => {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code: 1000, reason: 'closed', wasClean: true } as unknown as CloseEvent);
  });

  constructor(public readonly url: string) {
    mockWsInstances.push(this);
  }

  simulateOpen() {
    this.readyState = MockWebSocket.OPEN;
    this.onopen?.(new Event('open'));
  }

  simulateMessage(data: unknown) {
    this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) } as MessageEvent);
  }

  simulateClose(code = 1000, reason = '') {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.({ code, reason, wasClean: code === 1000 } as unknown as CloseEvent);
  }

  simulateError() {
    this.onerror?.(new Event('error'));
  }
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe('WsClient', () => {
  beforeEach(() => {
    mockWsInstances = [];
    vi.useFakeTimers();
    (globalThis as Record<string, unknown>).WebSocket = MockWebSocket as unknown;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('starts in disconnected state', () => {
    const client = new WsClient();
    expect(client.state).toBe('disconnected');
  });

  it('transitions to connecting state on connect()', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'token-abc');
    // isConnecting is true at this point
    expect(client.state).toBe('connecting');
  });

  it('sends auth message on socket open', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'token-abc');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: 'auth', token: 'token-abc' }));
  });

  it('transitions to connected after auth_success', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'token-abc');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'auth_success' });
    expect(client.state).toBe('connected');
  });

  it('dispatches non-control messages to registered onMessage callbacks', () => {
    const received: unknown[] = [];
    const client = new WsClient();
    client.onMessage((msg) => received.push(msg));
    client.connect('wss://example.com/ws', 'token-abc');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'shield_alert', payload: { severity: 'high' } });
    expect(received).toHaveLength(1);
    expect((received[0] as { type: string }).type).toBe('shield_alert');
  });

  it('also dispatches control messages (auth_success, ping) to onMessage callbacks', () => {
    const received: unknown[] = [];
    const client = new WsClient();
    client.onMessage((msg) => received.push(msg));
    client.connect('wss://example.com/ws', 'tok');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'auth_success' });
    expect(received).toHaveLength(1);
  });

  it('responds to gateway ping with a pong', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'tok');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.send.mockClear();
    ws.simulateMessage({ type: 'ping' });
    expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: 'pong' }));
  });

  it('shuts down on auth_error and does not reconnect', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'bad-token');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'auth_error' });
    // Advance timers to check no reconnect is attempted
    vi.advanceTimersByTime(10_000);
    expect(mockWsInstances).toHaveLength(1); // no new socket created
    expect(client.state).toBe('disabled');
  });

  it('schedules reconnect after unexpected close', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'tok');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'auth_success' });
    // Simulate unexpected disconnect
    ws.readyState = MockWebSocket.CLOSED;
    ws.onclose?.({ code: 1006, reason: '', wasClean: false } as unknown as CloseEvent);
    expect(client.state).toBe('reconnecting');
    // Advance past base delay (2s + jitter)
    vi.advanceTimersByTime(5_000);
    expect(mockWsInstances).toHaveLength(2);
  });

  it('does not reconnect after disconnect() is called', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'tok');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    client.disconnect();
    vi.advanceTimersByTime(60_000);
    expect(mockWsInstances).toHaveLength(1);
    expect(client.state).toBe('disabled');
  });

  it('send() is a no-op when not connected', () => {
    const client = new WsClient();
    // Should not throw
    client.send({ type: 'ping' });
  });

  it('onMessage cleanup removes callback', () => {
    const received: unknown[] = [];
    const client = new WsClient();
    const remove = client.onMessage((msg) => received.push(msg));
    remove();
    client.connect('wss://example.com/ws', 'tok');
    mockWsInstances[0]!.simulateOpen();
    mockWsInstances[0]!.simulateMessage({ type: 'custom' });
    expect(received).toHaveLength(0);
  });

  it('onStateChange fires on connect and disconnect', () => {
    const states: string[] = [];
    const client = new WsClient();
    client.onStateChange((s) => states.push(s));
    client.connect('wss://example.com/ws', 'tok');
    expect(states).toContain('connecting');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    expect(states).toContain('connected');
    client.disconnect();
    expect(states).toContain('disabled');
  });

  it('reconnect() resets backoff counter', () => {
    const client = new WsClient();
    client.connect('wss://example.com/ws', 'tok');
    const ws = mockWsInstances[0]!;
    ws.simulateOpen();
    ws.simulateMessage({ type: 'auth_success' });
    // Force a few reconnects
    ws.simulateClose(1006);
    vi.advanceTimersByTime(10_000);
    ws.simulateClose(1006);
    vi.advanceTimersByTime(10_000);
    // Now reconnect() resets
    client.reconnect(undefined, 'new-token');
    vi.advanceTimersByTime(5_000);
    // The first attempt after reconnect should send auth with new token
    const lastWs = mockWsInstances.at(-1)!;
    lastWs.simulateOpen();
    expect(lastWs.send).toHaveBeenCalledWith(JSON.stringify({ type: 'auth', token: 'new-token' }));
  });
});
