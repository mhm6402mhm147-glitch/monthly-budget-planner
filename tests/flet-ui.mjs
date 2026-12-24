import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const cwd = fileURLToPath(new URL('..', import.meta.url));
const storage = await mkdtemp(join(tmpdir(), 'planner-ui-test-'));
const env = { ...process.env, BUDGET_STORAGE_DIR: storage };
const python = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3');
const runPython = code => execFileSync(python, ['-c', code], { cwd, env, encoding: 'utf8' });
let server;
let browser;
let page;
let log = '';
const existingProfile = process.argv.includes('--existing-profile');
const defaultBrazilRegion = process.argv.includes('--brazil-national');
const brazilProfile = defaultBrazilRegion || process.argv.includes('--brazil');
try {
  if (existingProfile || brazilProfile) runPython(`
from src.database import Database
from src.profiles import Profiles
profiles = Profiles(Database())
if ${brazilProfile ? 'True' : 'False'}:
    profiles.create("Brazil example", "Personal", "BR", "${defaultBrazilRegion ? "" : "São Paulo"}", "USD", "en")
else:
    profiles.create("Studio", "Business", "PK", "Punjab", "PKR", "en")
    profiles.switch("original")
profiles.state["onboarded"] = True
profiles.save()
`);

  const reservation = createServer().listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const { port } = reservation.address();
  await new Promise(resolve => reservation.close(resolve));

  const url = `http://127.0.0.1:${port}/`;
  server = spawn(process.env.FLET_BIN || 'flet', ['run', '--web', '--host', '127.0.0.1', '--port', String(port), 'main.py'], {
    cwd, env, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.on('error', error => { log += error.message; });
  for (const stream of [server.stdout, server.stderr]) stream.on('data', chunk => { log += chunk; });
  let ready = false;
  for (let attempt = 0; attempt < 60 && server.exitCode === null; attempt++) {
    try { ready = (await fetch(url, { signal: AbortSignal.timeout(500) })).ok; } catch {}
    if (ready) break;
    await sleep(250);
  }
  assert.ok(ready, 'Flet server did not serve the app');

  const packaged = process.env.PLANNER_CHROMIUM ? null : (await import('@sparticuz/chromium')).default;
  browser = await chromium.launch({
    executablePath: process.env.PLANNER_CHROMIUM || await packaged.executablePath(),
    args: packaged?.args ?? [],
  });
  page = await browser.newPage({ viewport: { width: 460, height: 880 } });
  page.setDefaultTimeout(10000);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const accessibilitySwitch = page.locator('flt-semantics-placeholder');
  await accessibilitySwitch.waitFor({ state: 'attached', timeout: 25000 });
  await accessibilitySwitch.dispatchEvent('click');
  const button = name => page.getByRole('button', { name, exact: true });
  if (existingProfile || brazilProfile) await button('Keep rates offline').click();

  const demoTotals = async () => {
    await page.getByRole('group', { name: 'Monthly cash flow Income $3,550 Expenses $2,131 Net $1,419' }).waitFor();
    assert.match(await page.locator('body').ariaSnapshot(), /Savings rate 39\.97%/);
  };
  const switchProfile = async (name, currency) => {
    // Flutter's dropdown arrow is rendered on canvas. Its options are exposed to accessibility.
    await page.mouse.click(400, 95);
    await button(name).click();
    await page.getByRole('group', { name: `Previous month ${currency}` }).waitFor();
  };

  if (brazilProfile) {
    await page.getByRole('button', { name: /More sections/ }).click();
    await page.getByRole('menuitem', { name: 'Tax references', exact: true }).click();
    await page.getByRole('textbox', { name: 'Purchase price including tax', exact: true }).click();
    await sleep(220);
    await page.keyboard.type('100', { delay: 40 });
    await page.getByRole('group', {
      name: /Tax references.*Estimated tax: \$25\.58 · Total including tax: \$100(?:\.00)? ICMS \$18(?:\.00)? · PIS \$1\.35 · COFINS \$6\.23/,
    }).waitFor();
    const snapshot = await page.locator('body').ariaSnapshot();
    assert.match(snapshot, defaultBrazilRegion ? /São Paulo is the example when no state is selected/ : /São Paulo general internal ICMS rate is preset at 18%/);
    console.log('Brazil UI verified: São Paulo purchase estimate and breakdown' + (defaultBrazilRegion ? ' with no state selected.' : '.'));
  } else if (!existingProfile) {
    const steps = ['Name your profile', 'Choose a profile type', 'Choose your country',
      'Choose your state or province', 'Choose your profile currency', 'Choose your language',
      'Choose your colors', 'Explore the demo'];
    for (const [index, step] of steps.entries()) {
      await page.getByText(step, { exact: true }).waitFor();
      const text = await page.locator('body').ariaSnapshot();
      assert.doesNotMatch(text, /connect your account|sign.in|continue locally|cloud backup/i);
      if (index === 0) {
        await page.getByRole('textbox', { name: 'Profile name' }).click();
        await sleep(220);
        await page.keyboard.type('Studio', { delay: 40 });
      }
      if (index === 4 || index === 5) {
        await page.getByRole('button', { name: index === 4 ? /^Profile currency:/ : /^Language:/ }).click();
        const popup = page.getByRole('alertdialog');
        const search = popup.getByRole('textbox', { name: 'Search' });
        const queries = index === 4
          ? [['Pakistan', /^PKR ·/], ['India', /^INR ·/], ['dollar', /^USD ·/], ['pkr', /^PKR ·/]]
          : [['Urdu', /^اردو$/], ['اردو', /^اردو$/]];
        for (const [query, result] of queries) {
          await search.fill(query);
          await popup.getByRole('button', { name: result }).waitFor();
        }
        if (index === 4) await popup.getByRole('button', { name: /^PKR ·/ }).click();
        else await popup.getByRole('button', { name: 'Cancel', exact: true }).click();
      }
      await button(index === steps.length - 1 ? 'Open full demo' : 'Continue').click();
    }
    await button('Keep rates offline').click();
    await demoTotals();
    const profiles = runPython(`
import json
from src.database import Database
from src.profiles import Profiles
profiles = Profiles(Database())
print(json.dumps([profiles.active["name"], [item["name"] for item in profiles.state["profiles"]]]))
`);
    assert.deepEqual(JSON.parse(profiles), ['Demo', ['Demo', 'Studio']]);
    await button('Settings').click();
    await page.getByRole('button', { name: /Review legacy amounts/ }).waitFor();
    assert.doesNotMatch(await page.locator('body').ariaSnapshot(), /sign.in|cloud backup/i);
    console.log('Flet clean-install UI passed: local setup, exact demo totals, currency and language searches, and profile saved.');
  } else {
    await demoTotals();
    await switchProfile('Studio', 'PKR');
    await page.getByRole('button', { name: /More sections/ }).click();
    await page.getByRole('menuitem', { name: 'Subscriptions', exact: true }).click();
    await page.getByRole('group', { name: /Add: Subscription/ }).getByRole('button').click();
    const enter = async (name, value) => {
      await page.getByRole('textbox', { name, exact: true }).click();
      // Flutter activates its browser text editor after the pointer event reaches the canvas.
      await sleep(220);
      await page.keyboard.type(value, { delay: 40 });
    };
    await enter('Subscription name', 'Studio Internet');
    await enter('Monthly fee (PKR)', '2000');
    const fee = page.getByRole('textbox', { name: 'Monthly fee (PKR)', exact: true });
    assert.match(await fee.ariaSnapshot(), /: "2000"/);
    await button('Save').click();
    await page.getByRole('group', { name: /Studio Internet.*PKR\s*2,000/ }).waitFor();

    const stored = runPython(`
import json
from src.database import Database
from src.profiles import Profiles
profiles = Profiles(Database())
profile = profiles.active
db = profiles.database(profile)
subscriptions = db.rows("subscriptions")
print(json.dumps([profile["name"], db.setting("currency"), subscriptions[0]["amount"]]))
`);
    assert.deepEqual(JSON.parse(stored), ['Studio', 'PKR', 200000]);

    await button('Transactions').click();
    await page.getByRole('group', { name: /Add: Transaction/ }).getByRole('button').first().click();
    const editor = page.getByRole('alertdialog');
    await editor.getByRole('button', { name: '', exact: true }).nth(1).click();
    await button('Inventory').waitFor();
    await button('Add new category').click();
    await enter('New category name', 'A Studio supplies');
    await button('Save category').click();
    await button('Save category').waitFor({ state: 'hidden' });
    await editor.getByRole('button', { name: 'Cancel', exact: true }).click();

    const custom = runPython(`
import json
from src.database import Database
from src.profiles import Profiles
profiles = Profiles(Database())
print(json.dumps(profiles.database(profiles.active).setting("custom_categories")))
`);
    assert.deepEqual(JSON.parse(custom), ['A Studio supplies']);
    await page.getByRole('group', { name: /Add: Transaction/ }).getByRole('button').first().click();
    await editor.getByRole('button', { name: '', exact: true }).nth(1).click();
    await button('A Studio supplies').click();
    await enter('Description', 'Local test purchase');
    const amount = editor.getByRole('textbox', { name: 'Amount (PKR)' });
    await amount.click();
    await sleep(220);
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('2000', { delay: 40 });
    await editor.getByRole('button', { name: 'Save', exact: true }).click();
    await editor.waitFor({ state: 'hidden' });
    const transaction = runPython(`
import json
from src.database import Database
from src.profiles import Profiles
profiles = Profiles(Database())
record = next(item for item in profiles.database(profiles.active).rows("transactions") if item["description"] == "Local test purchase")
print(json.dumps([record["description"], record["category"], record["amount_minor"]]))
`);
    assert.deepEqual(JSON.parse(transaction), ['Local test purchase', 'A Studio supplies', 200000]);

    await switchProfile('Demo', 'USD');
    await button('Dashboard').click();
    await demoTotals();
    console.log('Flet UI passed: launch, online consent prompt, exact demo totals, profile switching, PKR 2,000 entry, category dropdown and SQLite persistence.');
  }
} catch (error) {
  if (log) console.error(log);
  if (page) console.error(await page.locator('body').ariaSnapshot());
  throw error;
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.pid) {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(server.pid), '/t', '/f'], { stdio: 'ignore' });
    } else {
      try { process.kill(-server.pid, 'SIGTERM'); } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
    await Promise.race([once(server, 'exit'), sleep(2500)]);
    server.stdout.destroy();
    server.stderr.destroy();
  }
  await rm(storage, { recursive: true, force: true });
}
