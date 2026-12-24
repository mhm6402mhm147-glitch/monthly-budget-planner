// Responsive check: every device size must show the full app with no
// horizontal page overflow, usable navigation and a centred donut.
// Run after `npm run build`:  node tests/viewport-check.mjs
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const viewports = [
  [360, 740, 'phone portrait'],
  [740, 360, 'phone landscape'],
  [768, 1024, 'tablet portrait'],
  [1024, 768, 'tablet landscape'],
  [1366, 768, 'laptop'],
  [1920, 1080, 'desktop'],
  [3440, 1440, 'ultrawide'],
];
const shots = fileURLToPath(new URL('../../screenshots/', import.meta.url));
await mkdir(shots, { recursive: true });
const server = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), preview: { host: '127.0.0.1', port: 0 } });
const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
let browser;
try {
  const packaged = process.env.PLANNER_CHROMIUM ? null : (await import('@sparticuz/chromium')).default;
  browser = await chromium.launch({
    executablePath: process.env.PLANNER_CHROMIUM || await packaged.executablePath(),
    args: packaged?.args ?? [],
  });
  // Onboard once into the demo, then reuse that saved workspace everywhere.
  const seed = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  seed.setDefaultTimeout(8000);
  await seed.goto(url);
  const labels = ['Name your profile', 'Choose a profile type', 'Choose your country',
    'Choose your state or province', 'Choose your profile currency', 'Choose your language',
    'Choose your colors', 'Explore the demo'];
  for (const [index, label] of labels.entries()) {
    await seed.getByRole('heading', { name: label, exact: true }).waitFor();
    if (index === 0) await seed.getByLabel('Profile name').fill('Studio');
    if (index === 1) await seed.getByLabel('Profile type').selectOption('Business');
    if (index === 2) await seed.getByLabel('Country').selectOption('PK');
    if (index === 3) await seed.getByLabel('State or province').fill('Punjab');
    await seed.getByRole('button', { name: index === labels.length - 1 ? 'Open full demo' : 'Continue', exact: true }).click();
  }
  await seed.getByRole('button', { name: 'Keep rates offline', exact: true }).click();
  await seed.getByText('$3,550', { exact: true }).first().waitFor();
  const workspace = await seed.evaluate(() => localStorage.getItem('budget-planner-profiles-v2'));
  assert.ok(workspace, 'demo workspace saved');
  await seed.close();

  for (const [width, height, label] of viewports) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 1100 });
    page.setDefaultTimeout(8000);
    await page.goto(url);
    await page.evaluate(value => localStorage.setItem('budget-planner-profiles-v2', value), workspace);
    await page.reload();
    const offline = page.getByRole('button', { name: 'Keep rates offline', exact: true });
    if (await offline.count()) await offline.click();
    for (const total of ['$3,550', '$2,131', '$1,419']) {
      await page.getByText(total, { exact: true }).first().waitFor();
    }
    const report = await page.evaluate(() => {
      const doc = document.documentElement;
      const ring = document.querySelector('.donut');
      let donutOffset = null;
      if (ring) {
        const outer = ring.getBoundingClientRect();
        const inner = ring.querySelector('.donut-center').getBoundingClientRect();
        donutOffset = Math.max(
          Math.abs((outer.left + outer.right) - (inner.left + inner.right)) / 2,
          Math.abs((outer.top + outer.bottom) - (inner.top + inner.bottom)) / 2,
        );
      }
      const nav = [...document.querySelectorAll('.bottom-bar button')].map(button => {
        const box = button.getBoundingClientRect();
        return { label: button.textContent.trim(), w: Math.round(box.width), h: Math.round(box.height),
          inView: box.right <= innerWidth + 1 && box.left >= -1 };
      });
      return {
        scrollWidth: doc.scrollWidth, innerWidth,
        overflow: doc.scrollWidth > innerWidth + 1,
        donutOffset, nav,
        cards: getComputedStyle(document.querySelector('.cards')).gridTemplateColumns.split(' ').length,
      };
    });
    assert.equal(report.overflow, false, `${label} ${width}x${height}: horizontal overflow ${report.scrollWidth}>${report.innerWidth}`);
    assert.ok(report.donutOffset !== null && report.donutOffset < 1.5, `${label}: donut off-centre by ${report.donutOffset}px`);
    assert.equal(report.nav.length, 4, `${label}: primary nav count`);
    for (const item of report.nav) {
      assert.ok(item.inView && item.h >= 40, `${label}: nav "${item.label}" unusable ${JSON.stringify(item)}`);
    }
    await page.screenshot({ path: `${shots}${width}x${height}.png` });
    // Navigation must actually work at this size, table page included.
    await page.getByRole('button', { name: 'Transactions', exact: true }).click();
    await page.waitForTimeout(250);
    const tableOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(tableOverflow, false, `${label}: transactions page overflows`);
    // Analytics section must be reachable and fit at this size too.
    await page.locator('#more-menu').click();
    await page.getByRole('button', { name: 'Analytics', exact: true }).click();
    await page.getByRole('heading', { name: 'Analytics', exact: true }).waitFor();
    await page.getByText('Daily burn rate', { exact: true }).first().waitFor();
    await page.getByText('Next-month forecast', { exact: true }).first().waitFor();
    const analyticsOverflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    assert.equal(analyticsOverflow, false, `${label}: analytics page overflows`);
    await page.screenshot({ path: `${shots}analytics-${width}x${height}.png` });
    await page.getByRole('button', { name: 'Dashboard', exact: true }).click();
    console.log(`PASS ${label} ${width}x${height} cards=${report.cards} donutOffset=${report.donutOffset.toFixed(2)}px nav=${report.nav.map(n => n.h).join('/')}px`);
    await page.close();
  }
  console.log('All viewports pass: no horizontal overflow, nav usable, totals exact, donut centred.');
} finally {
  await browser?.close();
  await server.close();
}
