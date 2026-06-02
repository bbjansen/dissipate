import type { MessageEnvelope } from './envelope';

export type Handler<M extends MessageEnvelope = MessageEnvelope, R = unknown> = (
  msg: M,
  ctx: { sender: chrome.runtime.MessageSender },
) => Promise<R>;

export type HandlerMap = Record<string, Handler>;

export function defineHandlers<H extends HandlerMap>(handlers: H): H {
  return handlers;
}

export function mergeHandlers(...maps: HandlerMap[]): HandlerMap {
  const out: HandlerMap = {};
  for (const map of maps) {
    for (const key of Object.keys(map)) {
      if (key in out) throw new Error(`duplicate handler: ${key}`);
      out[key] = map[key]!;
    }
  }
  return out;
}
