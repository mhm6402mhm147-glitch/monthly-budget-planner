import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, devices, webkit } from 'playwright-core';
import { preview } from 'vite';

const server = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), preview: { host: '127.0.0.1', port: 0 } });
let browser;
try {
  if (process.env.PLANNER_WEBKIT === '1') {
    browser = await webkit.launch();
  } else {
    const packaged = process.env.PLANNER_CHROMIUM ? null : (await import('@sparticuz/chromium')).default;
    browser = await chromium.launch({
      executablePath: process.env.PLANNER_CHROMIUM || await packaged.executablePath(),
      args: packaged?.args ?? [],
    });
  }
  const page = await browser.newPage(process.env.PLANNER_IPHONE_VIEWPORT === '1' ? devices['iPhone 13'] : {});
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
    if (index === 1) await page.getByLabel('Profile type').selectOption('Business');
    if (index === 4) {
      await page.getByRole('button', { name: /^Profile currency:/ }).click();
      const popup = page.getByRole('dialog', { name: 'Profile currency' });
      assert.equal(await popup.locator('.picker-results button').count(), 154);
      const search = popup.getByRole('searchbox');
      for (const [query, code] of [['India','INR'], ['dollar','USD'], ['pkr','PKR'], ['Pakistan','PKR']]) {
        await search.fill(query);
        await popup.getByRole('button', { name: new RegExp('^' + code + ' ·') }).waitFor();
      }
      await popup.getByRole('button', { name: /^PKR ·/ }).click();
    }
    if (index === 5) {
      await page.getByRole('button', { name: /^Language:/ }).click();
      const popup = page.getByRole('dialog', { name: 'Language' });
      for (const query of ['Urdu', 'اردو']) {
        await popup.getByRole('searchbox').fill(query);
        await popup.getByRole('button', { name: 'اردو', exact: true }).waitFor();
      }
      await popup.getByRole('button', { name: 'Cancel' }).click();
    }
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
  await page.getByLabel('Active profile').first().selectOption({ label: 'Studio · PKR' });
  await button('Transactions').click();
  const add = () => page.getByRole('button', { name: /Add: Transaction/ }).click();
  await add();
  const editor = page.getByRole('dialog');
  const categories = editor.getByLabel('Category', { exact: true });
  assert.ok((await categories.locator('option').allTextContents()).includes('Payroll'));
  await categories.selectOption({ label: 'Add new category' });
  await editor.getByLabel('New category name').fill('Studio supplies');
  await editor.getByRole('button', { name: 'Save category' }).click();
  await editor.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.reload();
  await button('Transactions').click();
  await add();
  await categories.selectOption({ label: 'Studio supplies' });
  await editor.getByLabel('Description').fill('Local test purchase');
  await editor.getByRole('spinbutton').fill('2000');
  await editor.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByText('Local test purchase', { exact: true }).waitFor();
  const row = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('budget-planner-profiles-v2'));
    return workspace.profiles.find(profile => profile.id === workspace.active).data.transactions.at(-1);
  });
  assert.equal(row.category, 'Studio supplies');
  assert.equal(row.amount, 200000);
  await button('Settings').click();
  await page.getByLabel('Preset colors').selectOption({ label: 'Dark' });
  await page.locator('.profile-shell.profile-dark').waitFor();
  await page.getByRole('button', { name: /^Language:/ }).click();
  const languagePopup = page.getByRole('dialog', { name: 'Language' });
  await languagePopup.getByRole('searchbox').fill('اردو');
  await languagePopup.getByRole('button', { name: 'اردو', exact: true }).click();
  await page.locator('html[lang="ur"][dir="rtl"]').waitFor();
  await page.reload();
  await page.locator('html[lang="ur"][dir="rtl"]').waitFor();
  await page.locator('.profile-shell.profile-dark').waitFor();
  assert.deepEqual(externalRequests, [], 'local setup, demo and file transfer should not make external requests');
  console.log('React clean-install UI passed: local setup, exact demo totals, reload, picker searches, category creation and reuse, exact PKR storage, JSON/CSV download/import, and persistent Urdu RTL and dark theme.');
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
