/**
 * Shadow-DOM scoped stylesheet for the feed overlay badges, banners, and prompts.
 *
 * Kept in a sibling so the renderer/orchestrator stay focused on DOM logic and
 * the visual tokens (colors, spacing, opacity) live in one declarative slab.
 */

export const OVERLAY_STYLES = `
  :host { display: block; position: relative; z-index: 100; font-family: system-ui, -apple-system, sans-serif; }
  .dissipate-bot-badge {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    font-size: 11px;
    cursor: help;
    padding: 2px 6px;
    border-radius: 4px;
    line-height: 1.4;
  }
  .dissipate-bot-badge.high { background: rgba(239, 68, 68, 0.12); color: #ef4444; }
  .dissipate-bot-badge.moderate { background: rgba(245, 158, 11, 0.12); color: #f59e0b; }
  .dissipate-bot-badge.hidden { display: none; }
  .dissipate-coord-alert {
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(245, 158, 11, 0.08);
    border-left: 2px solid #f59e0b;
    color: #d97706;
    border-radius: 0 4px 4px 0;
    padding: 4px 8px;
    font-size: 11px;
    margin-top: 3px;
    line-height: 1.4;
  }
  .dissipate-coord-alert .signal-bar {
    display: inline-flex;
    gap: 1px;
    align-items: flex-end;
    flex-shrink: 0;
  }
  .dissipate-coord-alert .signal-bar span {
    display: inline-block;
    width: 2px;
    background: #f59e0b;
    border-radius: 1px;
  }
  .dissipate-coord-alert .signal-bar span.dim { opacity: 0.25; }
  .dissipate-upgrade-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    background: rgba(59, 130, 246, 0.08);
    border-left: 2px solid #3b82f6;
    color: #60a5fa;
    border-radius: 0 4px 4px 0;
    padding: 4px 8px;
    font-size: 11px;
    margin-top: 3px;
    line-height: 1.4;
  }
  .dissipate-upgrade-banner .upgrade-text { cursor: pointer; }
  .dissipate-upgrade-banner .upgrade-text:hover { color: #93bbfd; }
  .dissipate-upgrade-banner .dismiss-btn {
    background: none;
    border: none;
    color: #3b82f6;
    cursor: pointer;
    font-size: 14px;
    padding: 0 2px;
    line-height: 1;
    opacity: 0.6;
  }
  .dissipate-upgrade-banner .dismiss-btn:hover { opacity: 1; }
`;

export const BADGE_CLASS = 'dissipate-bot-badge';
export const ALERT_CLASS = 'dissipate-coord-alert';
export const UPGRADE_BANNER_CLASS = 'dissipate-upgrade-banner';
