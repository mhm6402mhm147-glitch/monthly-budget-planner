import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  const packaged = process.env.PLANNER_CHROMIUM ? null : (await import('@sparticuz/chromium')).default;
  browser = await chromium.launch({
    executablePath: process.env.PLANNER_CHROMIUM || await packaged.executablePath(),
    args: packaged?.args ?? [],
  });
  const page = await browser.newPage();
  page.setDefaultTimeout(6500);
  const externalRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).protocol.startsWith('http') && new URL(request.url()).hostname !== '127.0.0.1') {
      externalRequests.push(request.url());
    }
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const demo = async () => {
    for (const total of ['$3,550', '$2,131', '$1,419', '39.97%']) {
      await page.getByText(total, { exact: true }).first().waitFor();
    }
  };
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`);
  const labels = ['Name your profile', 'Choose a profile type', 'Choose your country',
    'Choose your state or province', 'Choose your profile currency', 'Choose your language',
    'Choose your colors', 'Explore the demo'];
  for (const [index, label] of labels.entries()) {
    await page.getByRole('heading', { name: label, exact: true }).waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(), /connect your account|sign.in|continue locally|cloud backup/i);
    if (index === 0) await page.getByLabel('Profile name').fill('Studio');
    if (index === 4) assert.equal(await page.getByLabel('Profile currency').locator('option').count(), 154);
    if (index === 6) assert.equal(await page.getByLabel('Color scheme').locator('option').count(), 7);
    await button(index === labels.length - 1 ? 'Open full demo' : 'Continue').click();
  }
  await button('Keep rates offline').click();
  await demo();
  await page.reload();
  await demo();
  await button('Settings').click();
  assert.doesNotMatch(await page.getByRole('main').innerText(), /sign.in|cloud backup/i);
  assert.equal(await page.getByLabel('Active profile').first().locator('option').count(), 2);
  await page.evaluate(() => { window.showSaveFilePicker = undefined; });
  page.on('dialog', dialog => void dialog.accept());

  const exportFile = async format => {
    const downloading = page.waitForEvent('download');
    await button('Export ' + format).click();
    const download = await downloading;
    return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
  };
  const json = await exportFile('JSON');
  const csv = await exportFile('CSV');
  assert.ok(json.name.endsWith('.json') && csv.name.endsWith('.csv'));
  assert.equal(JSON.parse(json.bytes).profiles.length, 2);
  assert.match(csv.bytes.toString(), /date,type,category,name,amount,currency/);

  const importFile = file => page.getByLabel('Import JSON or CSV').setInputFiles({
    name: file.name, mimeType: 'application/octet-stream', buffer: file.bytes,
  });
  await importFile(csv);
  await page.getByText(/Imported transactions: [1-9]/).waitFor();
  await importFile(json);
  await page.getByLabel('Active profile').first().locator('option').nth(3).waitFor({ state: 'attached' });
  assert.deepEqual(externalRequests, [], 'local setup, demo and file transfer should not make external requests');
  console.log('React clean-install UI passed: local setup, exact demo totals, reload, Settings and JSON/CSV download/import.');
} catch (error) {
  if (browser) {
    const [page] = browser.contexts().flatMap(context => context.pages());
    if (page) console.error(await page.locator('body').ariaSnapshot());
  }
  throw error;
} finally {
  await browser?.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
