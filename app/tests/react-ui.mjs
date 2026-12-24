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
    if (index === 2) await page.getByLabel('Country').selectOption('PK');
    if (index === 3) await page.getByLabel('State or province').fill('Punjab');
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
    if (index === 6) assert.equal(await page.getByLabel('Color scheme').locator('option').count(), 11);
    await button(index === labels.length - 1 ? 'Open full demo' : 'Continue').click();
  }
  await button('Keep rates offline').click();
  await demo();
  const catalog = JSON.parse(await readFile(new URL('../src/data/presets.json', import.meta.url), 'utf8')).tax;
  const coveragePage = await browser.newPage();
  await coveragePage.goto(page.url());
  const workspace = await page.evaluate(() => JSON.parse(localStorage.getItem('budget-planner-profiles-v2')));
  await coveragePage.evaluate(workspace => {
    const demo = workspace.profiles.find(profile => profile.name === 'Demo');
    const date = demo.data.month + '-06';
    const legacy = [
      { id: 'linked/meals/old', name: 'Retired schedule', amount: 999, date, type: 'Expense', category: 'Food',
        linked: { source: 'meals', record: 'old' } },
      { id: 'linked/groceries/old', name: 'Retired shopping list', amount: 12345, date, type: 'Expense', category: 'Groceries',
        linked: { source: 'groceries', record: 'old' } },
    ];
    demo.data.meals = [{ id: 'old' }];
    demo.data.groceries = [{ id: 'old' }];
    demo.data.transactions.push(...legacy);
    localStorage.setItem('budget-planner-profiles-v2', JSON.stringify({ ...workspace, profiles: [demo] }));

  }, workspace);
  await coveragePage.reload();
  await coveragePage.getByRole('button', { name: 'Keep rates offline' }).click();
  for (const total of ['$3,550', '$2,131', '$1,419']) {
    await coveragePage.getByText(total, { exact: true }).first().waitFor();
  }
  const cleaned = await coveragePage.evaluate(() => JSON.parse(localStorage.getItem('budget-planner-profiles-v2')).profiles[0].data);
  assert.ok(!('groceries' in cleaned) && !('meals' in cleaned));
  assert.ok(cleaned.transactions.some(row => row.name === 'Grocery shops'));
  assert.ok(!cleaned.transactions.some(row => row.linked?.source === 'groceries' || row.linked?.source === 'meals'));
  await coveragePage.locator('#more-menu').click();
  assert.equal(await coveragePage.getByRole('button', { name: /meal & grocery/i }).count(), 0);
  await coveragePage.getByRole('button', { name: 'Tax references' }).click();

  const estimate = () => coveragePage.getByText(/Estimated tax/);
  await coveragePage.getByLabel('Taxable amount').fill('100');
  assert.equal(await estimate().count(), 0);
  await coveragePage.getByLabel('State or territory').selectOption({ label: 'California · statewide minimum (local rates may apply) · 7.25%' });
  await coveragePage.getByText(/Estimated tax.*7.25/).waitFor();

  await coveragePage.evaluate(({ codes, workspace }) => {
    const demo = workspace.profiles.find(profile => profile.name === 'Demo');
    localStorage.setItem('budget-planner-profiles-v2', JSON.stringify({
      ...workspace, active: codes[0],
      profiles: codes.map(code => ({ ...demo, id: code, country: code, region: '', name: code })),
    }));
  }, { codes: Object.keys(catalog), workspace });
  await coveragePage.reload();
  assert.equal(Object.keys(catalog).length, 41);
  const expected = { CH: 8.1, NO: 25, NZ: 15, AE: 5, SA: 15, CN: 13, JP: 10, KR: 10, SG: 9, BR: 25.58,
    MX: 16, ZA: 15, NG: 7.5, KE: 16, BD: 15, TR: 20 };
  for (const code of Object.keys(catalog).filter(code => code !== 'US')) {
    await coveragePage.getByLabel('Active profile').selectOption(code);
    await coveragePage.locator('#more-menu').click();
    await coveragePage.getByRole('button', { name: 'Tax references' }).click();
    await coveragePage.getByLabel(code === 'BR' ? 'Purchase price including tax' : 'Taxable amount').fill('100');
    const result = await estimate().innerText();
    assert.ok(result.includes('Total including tax'), code);
    if (code in expected) {
      const amount = result.match(/Estimated tax:\s*\$([\d.]+)/)?.[1];
      assert.equal(Number(amount), expected[code], code);
    }
  }
  await coveragePage.evaluate(() => {
    const key = 'budget-planner-profiles-v2';
    const state = JSON.parse(localStorage.getItem(key));
    state.profiles.find(profile => profile.id === 'BR').region = 'São Paulo';
    state.active = 'BR';
    localStorage.setItem(key, JSON.stringify(state));
    localStorage.setItem('planner-tax-v2/' + JSON.stringify(['BR', 'São Paulo']), JSON.stringify({
      rates: [{ label: 'CBS', rate: 0.9 }], source: 'https://example.com', updated: Date.now()
    }));
  });
  await coveragePage.reload();
  await coveragePage.locator('#more-menu').click();
  await coveragePage.getByRole('button', { name: 'Tax references' }).click();
  await coveragePage.getByLabel('Purchase price including tax').fill('100');
  await coveragePage.getByText(/Estimated tax.*25\.58.*\$100(?:\.00)?$/).waitFor();
  await coveragePage.getByText(/ICMS.*\$18(?:\.00)?.*PIS.*1\.35.*COFINS.*6\.23/).waitFor();
  await coveragePage.getByLabel('Supply type').selectOption('services');
  await coveragePage.getByLabel('Applicable municipal ISS rate (%)').fill('5');
  await coveragePage.getByText(/Estimated tax.*13.79/).waitFor();
  await coveragePage.getByLabel('Supply type').selectOption('goods');
  await coveragePage.getByLabel('IPI taxable base (optional)').fill('50');
  await coveragePage.getByLabel('IPI product rate from TIPI (%)').fill('10');
  await coveragePage.getByText(/Estimated tax.*30.12/).waitFor();
  await coveragePage.close();
  console.log('Browser verified all 41 offline country estimates and legacy planner cleanup.');
  const centering = await page.locator('.donut').evaluate(ring => {
    const outer = ring.getBoundingClientRect();
    const inner = ring.querySelector('.donut-center').getBoundingClientRect();
    return [Math.abs((outer.left + outer.right) - (inner.left + inner.right)),
      Math.abs((outer.top + outer.bottom) - (inner.top + inner.bottom))];
  });
  assert.ok(centering.every(delta => delta < 0.5));
  await page.reload();
  await demo();
  await button('Settings').click();
  assert.doesNotMatch(await page.getByRole('main').innerText(), /sign.in|cloud backup/i);
  assert.equal(await page.getByLabel('Active profile').first().locator('option').count(), 2);
  await page.evaluate(() => { window.showSaveFilePicker = undefined; });
  const confirmations = [];
  page.on('dialog', dialog => { confirmations.push(dialog.message()); void dialog.accept(); });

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
  await page.locator('#more-menu').click();
  await button('Subscriptions').click();
  await page.getByRole('button', { name: /Add: Subscription/ }).click();
  const subscription = page.getByRole('dialog');
  await subscription.getByLabel('Subscription name').fill('Local subscription');
  await subscription.getByRole('spinbutton').first().fill('2000');
  await subscription.getByRole('button', { name: 'Save', exact: true }).click();
  await button('Transactions').click();
  await page.getByText('Local subscription', { exact: true }).waitFor();
  await page.getByText('Debt owed', { exact: true }).waitFor();

  await page.locator('#more-menu').click();
  await button('Tax references').click();
  await page.getByLabel('Taxable amount').fill('1000');
  assert.match(await page.getByText(/Estimated tax/).innerText(), /180/);

  await page.locator('#more-menu').click();
  await button('Savings Goals').click();
  await page.getByRole('button', { name: /Add: Goal/ }).click();
  const goal = page.getByRole('dialog');
  await goal.getByLabel('Goal name').fill('Two month reserve');
  await goal.getByRole('spinbutton').first().fill('200');
  await goal.getByRole('spinbutton').last().fill('1000');
  const end = await page.evaluate(() => {
    const month = document.querySelector('input[type="month"]').value.split('-').map(Number);
    const next = new Date(month[0], month[1], 1);
    return next.getFullYear() + '-' + String(next.getMonth()+1).padStart(2, '0');
  });
  await goal.getByLabel('Target month').fill(end);
  await goal.getByRole('button', { name: 'Save', exact: true }).click();
  const target = page.getByRole('row', { name: /Two month reserve/ });
  assert.match(await target.getByRole('cell').nth(3).innerText(), /800/); // exact remaining months: next-month target due in full
  await button('Dashboard').click();
  await page.getByText('Monthly target plan', { exact: true }).waitFor();

  // Simulate a previously downloaded quote while network consent remains off.
  await page.evaluate(() => {
    localStorage.setItem('monthly-budget-planner-exchange-rates-v1', JSON.stringify({
      quotes: { PKR: { rate: 100, updatedAt: Date.now() - 60_000, source: 'ExchangeRate-API' } },
    }));
  });
  await page.reload();
  await button('Settings').click();
  await page.getByRole('button', { name: /^Profile currency:/ }).click();
  await page.getByRole('dialog').getByRole('searchbox').fill('USD');
  await page.getByRole('dialog').getByRole('button', { name: /^USD ·/ }).click();
  await page.getByRole('button', { name: /^Profile currency: USD/ }).waitFor();
  assert.ok(confirmations.some(text => text.includes('1 PKR = 0.01 USD')));
  const converted = await page.evaluate(() => {
    const workspace = JSON.parse(localStorage.getItem('budget-planner-profiles-v2'));
    return workspace.profiles.find(profile => profile.id === workspace.active).data;
  });
  assert.equal(converted.subscriptions[0].amount, 2000);
  assert.equal(converted.transactions.find(row => row.name === 'Local subscription').amount, 2000);
  assert.equal(converted.transactions.find(row => row.name === 'Local test purchase').amount, 2000);

  await button('Settings').click();
  await page.getByLabel('Preset colors').selectOption({ label: 'Dark' });
  await page.locator('.profile-shell.profile-dark').waitFor();
  await page.getByRole('button', { name: /^Language:/ }).click();
  const languagePopup = page.getByRole('dialog', { name: 'Language' });
  await languagePopup.getByRole('searchbox').fill('اردو');
  await languagePopup.getByRole('button', { name: 'اردو', exact: true }).click();
  await page.locator('html[lang="ur"][dir="rtl"]').waitFor();
  assert.equal(await page.evaluate(async () => (await document.fonts.load('15px "Jameel Noori Nastaliq"', 'اردو')).length), 1);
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
