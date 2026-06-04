import type { MessageEnvelope } from './envelope';
import { mergeHandlers, type HandlerMap } from './handler-registry';

export type RouterResult<T = unknown> =
  | { ok: true; value: T }
  | { ok: false; error: { code: string; message: string } };

/**
 * Pre-dispatch authorisation decision. `allowed: false` short-circuits the
 * router and returns an `UNAUTHORIZED` error to the sender — the handler is
 * never invoked.
 */
export interface PolicyDecision {
  allowed: boolean;
  reason?: string;
}

/**
 * Inspects a (messageType, sender) pair and decides whether the router may
 * dispatch. Composition roots are expected to supply one — without a policy
 * the router accepts every message and logs a warning at startup.
 */
export type Policy = (
  messageType: string,
  sender: chrome.runtime.MessageSender | undefined
) => PolicyDecision;

export interface RouterOptions {
  policy?: Policy;
}

export interface Router {
  register(...maps: HandlerMap[]): void;
  handle(
    msg: MessageEnvelope,
    ctx: { sender: chrome.runtime.MessageSender }
  ): Promise<RouterResult>;
  listen(): void;
}

export function createRouter(opts: RouterOptions = {}): Router {
  if (!opts.policy) {
    console.warn(
      '[Dissipate Router] no policy supplied — all messages will be accepted. ' +
        'Pass `policy` to createRouter() for sender-identity gating.'
    );
  }
  let merged: HandlerMap = {};
  const router: Router = {
    register(...maps) {
      merged = mergeHandlers(merged, ...maps);
    },
    async handle(msg, ctx) {
      if (opts.policy) {
        const decision = opts.policy(msg.type, ctx.sender);
        if (!decision.allowed) {
          return {
            ok: false,
            error: {
              code: 'UNAUTHORIZED',
              message: decision.reason ?? `message ${msg.type} rejected by policy`,
            },
          };
        }
      }
      const handler = merged[msg.type];
      if (!handler) {
        return {
          ok: false,
          error: { code: 'UNKNOWN_MESSAGE', message: `no handler for ${msg.type}` },
        };
      }
      try {
        const value = await handler(msg, ctx);
        return { ok: true, value };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false, error: { code: 'HANDLER_ERROR', message } };
      }
    },
    listen() {
      chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        router.handle(msg as MessageEnvelope, { sender }).then(sendResponse);
        return true; // keep channel open for async response
      });
    },
  };
  return router;
}
