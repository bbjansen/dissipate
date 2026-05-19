/**
 * Debug script — launches browser with cookies, navigates to X,
 * logs every response to see what's happening.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';

const COOKIE_PATH = process.argv[2] || 'data/cookies/account-1.json';

async function main() {
  const cookies = JSON.parse(readFileSync(COOKIE_PATH, 'utf-8'));
  console.log(`Loaded ${cookies.length} cookies from ${COOKIE_PATH}`);

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: 'en-US',
  });
  await context.addCookies(cookies);
  const page = await context.newPage();

  // Log ALL responses
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/i/api/graphql/')) {
      const endpoint = url.match(/graphql\/[^/]+\/(\w+)/)?.[1] || 'unknown';
      console.log(`[GRAPHQL] ${response.status()} ${endpoint}`);
      if (response.status() === 200) {
        try {
          const json = await response.json();
          const str = JSON.stringify(json).length;
          console.log(`  -> ${str} bytes`);
        } catch {
          console.log(`  -> could not read body`);
        }
      }
    } else if (url.includes('/i/api/')) {
      console.log(`[API] ${response.status()} ${url.split('?')[0].slice(-50)}`);
    }
  });

  // Check if we're logged in
  console.log('\nNavigating to x.com/home...');
  await page.goto('https://x.com/home', { waitUntil: 'domcontentloaded', timeout: 30000 });

  // Wait for page to settle
  await page.waitForTimeout(5000);

  // Check URL — if redirected to login, cookies are bad
  const currentUrl = page.url();
  console.log(`\nCurrent URL: ${currentUrl}`);
  if (currentUrl.includes('login') || currentUrl.includes('flow')) {
    console.log('NOT LOGGED IN — cookies are expired or invalid');
  } else {
    console.log('LOGGED IN — session is valid');
  }

  // Try scrolling
  console.log('\nScrolling 3 times...');
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => window.scrollBy(0, window.innerHeight));
    await page.waitForTimeout(2000);
  }

  console.log('\nWaiting 10s for any remaining responses...');
  await page.waitForTimeout(10000);

  await browser.close();
  console.log('\nDone.');
}

main().catch(console.error);
