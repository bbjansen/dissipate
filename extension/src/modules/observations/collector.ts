/// <reference types="chrome"/>
/**
 * ObservationCollector — reads the social-media feed DOM via a platform
 * adapter, deduplicates observations, and batches them for processing.
 *
 * Ported from `content-scripts/observation.collector.ts`. The platform
 * adapter is currently sourced from `content-scripts/adapters/twitter.adapter.ts`;
 * Phase 7 will move it to `platform/twitter/`.
 */

import type { PlatformAdapter } from '../../content-scripts/adapters/platform-adapter.interface';
import type { RawObservation } from './types';

export interface CollectorConfig {
  adapter: PlatformAdapter;
  sessionId: string;
  /** Skip the same post_id within this window (ms). Default: 5000. */
  dedupeWindowMs: number;
  /** Flush when the internal queue reaches this size. Default: 10. */
  batchMaxSize: number;
  /** Periodic flush interval (ms). Default: 2000. */
  batchFlushIntervalMs: number;
}

export class ObservationCollector {
  private observer: MutationObserver | null = null;
  private queue: RawObservation[] = [];
  private seenIds = new Map<string, number>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly config: CollectorConfig) {}

  start(): void {
    const feedSelector = this.config.adapter.getSelectors().feed_container;
    const feedEl = document.querySelector(feedSelector);

    if (!feedEl) {
      requestIdleCallback(() => this.start(), { timeout: 3000 });
      return;
    }

    const validationResult = this.config.adapter.validateSelectors();
    try {
      chrome.runtime.sendMessage(
        { type: 'SELECTOR_VALIDATION', payload: validationResult },
        () => { void chrome.runtime.lastError; },
      );
    } catch {
      // Extension context invalidated — ignore
    }

    this.observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (!(node instanceof Element)) continue;
          this.handleElement(node);
        }
      }
    });

    this.observer.observe(feedEl, this.config.adapter.getFeedObserverConfig());
    this.scheduleFlush();
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    this.flush();
  }

  private handleElement(element: Element): void {
    const obs = this.config.adapter.extractObservation(element);
    if (!obs) return;

    const dedupeKey = `${obs.platform}:${obs.platform_post_id}`;
    const now = Date.now();
    const lastSeen = this.seenIds.get(dedupeKey) ?? 0;
    if (now - lastSeen < this.config.dedupeWindowMs) return;
    this.seenIds.set(dedupeKey, now);

    obs.collector_session_id = this.config.sessionId;
    this.queue.push(obs);

    if (this.queue.length >= this.config.batchMaxSize) this.flush();
  }

  private flush(): void {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0);
    try {
      chrome.runtime.sendMessage(
        { type: 'OBSERVATION_BATCH', payload: batch },
        () => { void chrome.runtime.lastError; },
      );
    } catch {
      // Extension context invalidated (e.g. extension reloaded) — drop batch silently
    }
  }

  private scheduleFlush(): void {
    this.flushTimer = setTimeout(() => {
      this.flush();
      this.scheduleFlush();
    }, this.config.batchFlushIntervalMs);
  }
}
