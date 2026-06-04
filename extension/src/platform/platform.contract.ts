import type { RawObservation } from '../shared/types/observation.types';
import type {
  PlatformType,
  SelectorConfig,
  SelectorValidationResult,
} from '../shared/types/platform.types';

export interface PlatformAdapter {
  readonly platform: PlatformType;

  /** Returns the MutationObserver config for this platform's feed container. */
  getFeedObserverConfig(): MutationObserverInit;

  /**
   * Extracts a RawObservation from a DOM element.
   * Returns null if the element is not a recognizable feed item (ad, UI chrome).
   * Must complete in < 5ms — synchronous DOM reads only.
   */
  extractObservation(element: Element): RawObservation | null;

  /** Returns the active SelectorConfig. */
  getSelectors(): SelectorConfig;

  /**
   * Replaces the active SelectorConfig with a server-pushed version.
   * No-op if config.version <= current version.
   */
  updateSelectors(config: SelectorConfig): void;

  /**
   * Validates current selectors against the live page DOM.
   * Called on startup and after each config update.
   */
  validateSelectors(): SelectorValidationResult;
}
