'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { serveDemo } = require('./demo');
const mod = require('./demo-mod.json');
const extension = path.resolve(__dirname, '../dist/browser-extension');

async function run() {
  const { server, origin } = await serveDemo();
  let context;
  try {
    context = await chromium.launchPersistentContext('', {
      channel: 'chromium', headless: true, viewport: { width: 820, height: 900 },
      args: ['--disable-extensions-except=' + extension, '--load-extension=' + extension],
    });
    context.setDefaultTimeout(20000);
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const page = context.pages()[0];
    const errors = [];
    context.on('weberror', err => errors.push(err.error().message));
    await page.goto(origin);
    await page.locator('#queue').waitFor();
    await page.locator('#__debug-overlay-root').waitFor({ state: 'attached' });
    console.log('Chromium', context.browser().version(), 'extension', await worker.evaluate(() => chrome.runtime.getManifest().version));

    // Load the shipped side panel document in a background tab. It connects
    // through the real extension port to the active demo tab.
    const panel = await context.newPage();
    await page.bringToFront();
    await panel.goto(new URL('/side-panel.html', worker.url()).href);
    await panel.locator('body[data-mode="main"]').waitFor();
    const power = panel.locator('#power');
    const toggle = async (on) => {
      if (await power.getAttribute('aria-pressed') !== String(on)) await power.click();
      await panel.waitForFunction(value => document.querySelector('#power').getAttribute('aria-pressed') === value, String(on));
    };
    const list = async () => {
      await toggle(true);
      const mods = panel.locator('[data-view="mods"]');
      if (await mods.getAttribute('aria-pressed') !== 'true') await mods.click();
      await panel.getByText('Import a mods package').waitFor();
    };
    const importFile = async (file) => {
      await list();
      const picker = panel.waitForEvent('filechooser');
      await panel.getByText('Import a mods package').click();
      await (await picker).setFiles(file);
    };
    const remove = async () => {
      await list();
      await panel.locator('.rrow').filter({ hasText: mod.label }).locator('.rm').click();
      await checkStyle(false);
      await toggle(false);
    };
    const checkStyle = async (active) => {
      await page.waitForFunction(on => {
        const queue = getComputedStyle(document.querySelector('#queue'));
        const meta = getComputedStyle(document.querySelector('.item p'));
        return queue.backgroundColor === (on ? 'rgb(21, 35, 50)' : 'rgb(255, 255, 255)') &&
          meta.fontSize === (on ? '15px' : '12px');
      }, active);
    };
    const capture = async (name) => {
      if (process.argv.includes('--screenshots')) {
        await page.locator('#queue').screenshot({ path: path.resolve(__dirname, '../docs/images/' + name + '.png') });
      }
    };
    await checkStyle(false);
    await capture('before');
    const sample = page.waitForEvent('download');
    await page.getByText('Download the sample mod').click();
    const json = await (await sample).path();
    await importFile({ name: 'mods.json', mimeType: 'application/json', buffer: fs.readFileSync(json) });
    await checkStyle(true);
    await toggle(false);
    await capture('after');
    await page.locator('#add').click();
    await page.waitForFunction(() => {
      const rows = document.querySelectorAll('.item p');
      return rows.length === 4 && getComputedStyle(rows[3]).fontSize === '15px';
    });
    console.log('PASS  JSON import, computed styles, new row');
    await page.reload();
    await checkStyle(true);
    await page.goto(origin + '/other');
    await page.locator('#__debug-overlay-root').waitFor({ state: 'attached' });
    await checkStyle(false);
    await page.goto(origin);
    await checkStyle(true);
    console.log('PASS  reload and exact path scope');
    await list();
    const exported = page.waitForEvent('download');
    await panel.getByText("Export this site's mods").click();
    const zip = await exported;
    assert.match(zip.suggestedFilename(), /^mods-.*\.zip$/);
    await remove();
    await importFile({ name: zip.suggestedFilename(), mimeType: 'application/zip',
      buffer: fs.readFileSync(await zip.path()) });
    await checkStyle(true);
    await remove();
    await page.reload();
    await page.locator('#__debug-overlay-root').waitFor({ state: 'attached' });
    await checkStyle(false);
    assert.deepEqual(errors, []);
    console.log('PASS  ZIP export, remove, ZIP import, remove and reload');
  } finally {
    server.close();
    await context?.close();
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
