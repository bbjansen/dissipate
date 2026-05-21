/// <reference types="chrome"/>

const RADAR_SCRAPE_ALARM = 'radar-scrape';
const SCRAPE_INTERVAL_MINUTES = 30;

export function initRadarScrape(): void {
  chrome.alarms.get(RADAR_SCRAPE_ALARM, (existing) => {
    if (!existing) {
      chrome.alarms.create(RADAR_SCRAPE_ALARM, {
        delayInMinutes: 1,
        periodInMinutes: SCRAPE_INTERVAL_MINUTES,
      });
    }
  });
}

export async function handleRadarScrapeAlarm(): Promise<void> {
  const tabs = await chrome.tabs.query({ url: ['*://x.com/*', '*://twitter.com/*'] });
  if (tabs.length === 0) {
    console.log('[radar-scrape] No X tab found, skipping');
    return;
  }

  const tab = tabs[0];
  if (!tab || !tab.id) return;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'RADAR_TRIGGER_COLLECT' });
    console.log('[radar-scrape] Triggered collection on tab', tab.id);
  } catch (err) {
    console.debug('[radar-scrape] Failed to trigger collection:', err);
  }
}

export function getRadarScrapeStatus(): { lastRun: string | null; nextRun: string | null } {
  return { lastRun: null, nextRun: null };
}
