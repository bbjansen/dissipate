/**
 * WsClient — transport-only WebSocket client.
 *
 * Responsibilities (transport layer only):
 *  - connect / disconnect
 *  - exponential-backoff reconnect with jitter
 *  - keep-alive heartbeat (ping/pong)
 *  - fan-out inbound messages to registered callbacks
 *
 * What stays OUT of this class (shield-specific, handled in modules/shield):
 *  - decoding shield_alert payloads
 *  - dispatching scores / notifications
 *  - reading JWT / gateway URL (caller passes them in via connect())
 */

import type { WsMessage, WsOutbound, WsConnectionState } from './types';

const LOG_PREFIX = '[sync/WsClient]';

const RECONNECT_BASE_MS = 2_000;
const RECONNECT_MAX_MS = 60_000;
const PING_INTERVAL_MS = 25_000;

/** Callback invoked when a message arrives on the socket. */
export type MessageCallback = (msg: WsMessage) => void;

export interface WsClientOptions {
  /** Called with each raw-parsed inbound message. */
  onMessage?: MessageCallback;
  /** Called when the connection state changes. */
  onStateChange?: (state: WsConnectionState) => void;
}

export class WsClient {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private isConnecting = false;
  private isShutdown = false;
  private gatewayUrl = '';
  private authToken = '';

  private readonly listeners: Set<MessageCallback> = new Set();
  private readonly stateListeners: Set<(state: WsConnectionState) => void> = new Set();

  constructor(private readonly options: WsClientOptions = {}) {
    if (options.onMessage) this.listeners.add(options.onMessage);
    if (options.onStateChange) this.stateListeners.add(options.onStateChange);
  }

  // ─── Public API ─────────────────────────────────────────────────────────────

  /**
   * Start a connection to the gateway.
   * Safe to call multiple times — no-ops if already connected/connecting.
   */
  connect(gatewayUrl: string, authToken: string): void {
    this.gatewayUrl = gatewayUrl;
    this.authToken = authToken;
    this.isShutdown = false;
    this.doConnect();
  }

  /**
   * Gracefully close the socket and stop all timers.
   * After calling disconnect(), reconnection will NOT be attempted.
   */
  disconnect(): void {
    this.shutdown();
  }

  /**
   * Re-connect from a clean state (e.g., after a token refresh).
   * Resets the shutdown flag and the backoff counter.
   */
  reconnect(gatewayUrl?: string, authToken?: string): void {
    if (gatewayUrl) this.gatewayUrl = gatewayUrl;
    if (authToken) this.authToken = authToken;
    this.shutdown();
    this.isShutdown = false;
    this.reconnectAttempts = 0;
    this.doConnect();
  }

  /** Send a message if the socket is open; silently drops otherwise. */
  send(msg: WsOutbound): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  /**
   * Register a callback to be invoked for every inbound message.
   * Returns a cleanup function that removes the callback.
   */
  onMessage(cb: MessageCallback): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /**
   * Register a callback to be notified of connection state changes.
   * Returns a cleanup function.
   */
  onStateChange(cb: (state: WsConnectionState) => void): () => void {
    this.stateListeners.add(cb);
    return () => this.stateListeners.delete(cb);
  }

  /** Current connection state. */
  get state(): WsConnectionState {
    if (this.isShutdown) return 'disabled';
    if (this.ws?.readyState === WebSocket.OPEN) return 'connected';
    if (this.ws?.readyState === WebSocket.CONNECTING || this.isConnecting) return 'connecting';
    if (this.reconnectTimer !== null) return 'reconnecting';
    return 'disconnected';
  }

  // ─── Internals ──────────────────────────────────────────────────────────────

  private emitState(): void {
    const s = this.state;
    for (const cb of this.stateListeners) cb(s);
  }

  private emitMessage(msg: WsMessage): void {
    for (const cb of this.listeners) cb(msg);
  }

  private doConnect(): void {
    if (this.isConnecting || this.isShutdown) return;
    if (this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING)
      return;

    if (!this.gatewayUrl || !this.authToken) {
      console.log(LOG_PREFIX, 'No gateway URL or auth token — skipping connect');
      return;
    }

    this.isConnecting = true;
    this.emitState();

    try {
      console.log(LOG_PREFIX, 'Connecting to', this.gatewayUrl);
      const socket = new WebSocket(this.gatewayUrl);
      this.ws = socket;

      socket.onopen = () => {
        this.isConnecting = false;
        console.log(LOG_PREFIX, 'Connected — sending auth');
        socket.send(JSON.stringify({ type: 'auth', token: this.authToken }));
        this.startPing();
        this.emitState();
      };

      socket.onmessage = (event) => {
        if (typeof event.data !== 'string') return;
        let msg: WsMessage;
        try {
          msg = JSON.parse(event.data) as WsMessage;
        } catch {
          console.warn(LOG_PREFIX, 'Failed to parse message:', String(event.data).slice(0, 200));
          return;
        }

        // Handle transport-level control messages internally
        if (msg.type === 'auth_success') {
          console.log(LOG_PREFIX, 'Authenticated');
          this.reconnectAttempts = 0;
        } else if (msg.type === 'auth_error') {
          console.error(LOG_PREFIX, 'Auth rejected — shutting down');
          this.shutdown();
          return;
        } else if (msg.type === 'ping') {
          this.send({ type: 'pong' });
        }

        // Fan-out to all listeners (including control messages — callers can filter)
        this.emitMessage(msg);
      };

      socket.onclose = (event) => {
        this.isConnecting = false;
        this.stopPing();
        this.ws = null;
        console.log(LOG_PREFIX, 'Disconnected:', event.code, event.reason);
        this.emitState();
        // 4001 = auth rejected — no reconnect
        if (!this.isShutdown && event.code !== 4001) {
          this.scheduleReconnect();
        }
      };

      socket.onerror = () => {
        this.isConnecting = false;
        console.error(LOG_PREFIX, 'WebSocket error');
        // onclose fires after onerror and triggers the reconnect
      };
    } catch (err) {
      this.isConnecting = false;
      console.error(LOG_PREFIX, 'Failed to create WebSocket:', err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.isShutdown) return;
    if (this.reconnectTimer !== null) return;

    const base = Math.min(
      RECONNECT_BASE_MS * Math.pow(2, this.reconnectAttempts),
      RECONNECT_MAX_MS
    );
    const delay = base + base * 0.25 * Math.random();
    this.reconnectAttempts++;

    console.log(
      LOG_PREFIX,
      `Reconnecting in ${Math.round(delay / 1000)}s (attempt ${this.reconnectAttempts})`
    );
    this.emitState();

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.doConnect();
    }, delay);
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'ping' }));
      }
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private shutdown(): void {
    this.isShutdown = true;
    this.stopPing();
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close(1000, 'client shutdown');
      this.ws = null;
    }
    this.emitState();
  }
}

/** Module-level singleton — entry/service-worker.ts wires this up. */
export const wsClient = new WsClient();
