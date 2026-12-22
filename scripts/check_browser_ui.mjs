// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import test from 'node:test';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const packagePath = process.env.WRAPPED_PLAYWRIGHT_MODULE;
const { chromium } = await import(packagePath ? pathToFileURL(packagePath).href : 'playwright-core');
const root = new URL('../', import.meta.url);
const staged = process.env.WRAPPED_UI_SITE
  ? pathToFileURL(resolve(process.env.WRAPPED_UI_SITE) + sep)
  : null;
const snapshots = Object.fromEntries(await Promise.all(['real', 'mock'].map(async name => [
  name, await readFile(new URL('data/' + name + '.json', root)),
])));
const files = new Map([
  ['/github-wrapped/', ['index.html', 'text/html']],
  ...['app', 'chart', 'collect', 'collect-worker', 'export', 'insights', 'live-source', 'video']
    .map(name => ['/github-wrapped/web/' + name + '.js', ['web/' + name + '.js', 'text/javascript']]),
  ['/github-wrapped/web/style.css', ['web/style.css', 'text/css']],
]);

async function localServer() {
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname;
    const match = /^\/github-wrapped\/data\/(real|mock)\.json$/.exec(path);
    if (match) {
      response.writeHead(200, { 'Content-Type': 'application/json' }).end(snapshots[match[1]]);
      return;
    }
    const asset = files.get(path);
    if (!asset) {
      response.writeHead(404).end();
      return;
    }
    const [file, type] = asset;
    let body = await readFile(new URL(file, staged && !url.searchParams.has('unembedded') ? staged : root), 'utf8');
    if (!staged && file === 'index.html' && !url.searchParams.has('unembedded')) {
      const marker = '<script id="bundled-snapshot" type="application/json"></script>';
      assert.ok(body.includes(marker), 'Pages uses a placeholder for the bundled snapshot');
      const safeSnapshot = snapshots.real.toString().replaceAll('<', '\\u003c');
      body = body.replace(marker, marker.replace('</script>', safeSnapshot + '</script>'));
    }
    response.writeHead(200, { 'Content-Type': type }).end(body);
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

async function importSnapshot(page, snapshot) {
  await page.locator('#import').setInputFiles({
    name: 'snapshot.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(snapshot)),
  });
}

async function changeInput(page, id, value) {
  await page.locator('#' + id).evaluate((element, next) => {
    element.value = next;
    element.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(value));
}

async function see(page, selector, text) {
  try {
    await page.waitForFunction(([selector, text]) => document.querySelector(selector)?.textContent.includes(text), [selector, text]);
  } catch (error) {
    const actual = await page.locator(selector).textContent({ timeout: 500 });
    throw new Error(selector + ' should contain ' + JSON.stringify(text) + ', got ' + JSON.stringify(actual), { cause: error });
  }
}

async function collectRoute(route) {
  const address = new URL(route.request().url());
  const isBundledHandle = address.pathname.includes('/marcelpetrick')
    || address.searchParams.get('q')?.includes('author:marcelpetrick');
  const login = isBundledHandle ? 'marcelpetrick' : 'fixture-user';
  const id = isBundledHandle ? 22 : 20;
  const repository = { id, name: 'night-garden', full_name: login + '/night-garden', stargazers_count: 21, forks_count: 3 };
  if (address.pathname === '/users/limited-user') {
    await route.fulfill({
      status: 403,
      headers: {
        'Access-Control-Expose-Headers': 'Retry-After, X-RateLimit-Remaining',
        'X-RateLimit-Remaining': '0', 'Retry-After': '60',
      },
      json: { message: 'API rate limit exceeded' },
    });
    return;
  }
  if (address.pathname === '/users/unknown-user') {
    await route.fulfill({ status: 404, json: { message: 'Not Found' } });
    return;
  }
  if (address.pathname === '/users/' + login) {
    await route.fulfill({
      headers: { 'Access-Control-Expose-Headers': 'X-RateLimit-Remaining', 'X-RateLimit-Remaining': '17' },
      json: { id, login, type: 'User' },
    });
    return;
  }
  if (address.pathname === '/users/' + login + '/repos') {
    await route.fulfill({ json: [repository] });
    return;
  }
  const year = (address.searchParams.get('q')?.match(/author-date:(\d{4})-/)?.[1]
    ?? address.searchParams.get('since')?.slice(0, 4));
  assert.ok(['2025', '2026'].includes(year), 'The selected year bounds the request');
  const days = year === '2025' ? ['01-02', '01-09'] : ['01-02', '01-03', '01-07'];
  const commits = days.map((day, index) => ({
    sha: String(index).repeat(40),
    author: { id, login },
    commit: { author: { date: year + '-' + day + 'T10:00:00Z' }, message: 'Improve garden notes' },
    repository,
  }));
  if (address.pathname === '/search/commits') {
    await route.fulfill({ json: { total_count: commits.length, incomplete_results: false, items: commits } });
    return;
  }
  assert.equal(address.pathname, '/repos/' + login + '/night-garden/commits');
  await route.fulfill({ json: commits });
}

async function checkRecorderFailures(page) {
  const results = await page.evaluate(async () => {
    const { createTimelineVideo } = await import('./web/video.js');
    const dataset = await fetch('data/mock.json').then(response => response.json());
    const settings = { scale: 'linear', startWeek: 0, endWeek: 0 };
    const state = { stats: { commits: '11', repos: '4', weeks: '3' } };
    const nativeRecorder = window.MediaRecorder;
    const outcomes = [];
    async function recordError(configure) {
      try {
        configure();
        await createTimelineVideo(dataset, settings, state);
        outcomes.push('unexpected success');
      } catch (error) {
        outcomes.push(error.message);
      } finally {
        delete document.hidden;
        window.MediaRecorder = nativeRecorder;
      }
    }

    await recordError(() => { window.MediaRecorder = undefined; });
    await recordError(() => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    });
    await recordError(() => {
      let reads = 0;
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => ++reads > 1 });
    });
    await recordError(() => {
      window.MediaRecorder = class UnsupportedRecorder {
        static isTypeSupported = () => true;
        start() { throw new DOMException('Unsupported codec', 'NotSupportedError'); }
      };
    });
    await recordError(() => {
      window.MediaRecorder = class DeniedRecorder {
        static isTypeSupported = () => true;
        start() { throw new DOMException('Recording denied', 'SecurityError'); }
      };
    });
    await recordError(() => {
      window.MediaRecorder = class InterruptedRecorder extends EventTarget {
        static isTypeSupported = () => true;
        state = 'inactive';
        start() {
          this.state = 'recording';
          setTimeout(() => this.stop(), 0);
        }
        stop() {
          this.state = 'inactive';
          this.dispatchEvent(new Event('stop'));
        }
      };
    });
    await recordError(() => {
      window.MediaRecorder = class HiddenRecorder extends EventTarget {
        static isTypeSupported = () => true;
        state = 'inactive';
        start() {
          this.state = 'recording';
          setTimeout(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
          }, 0);
        }
        stop() { this.state = 'inactive'; }
      };
    });
    await recordError(() => {
      window.MediaRecorder = class EmptyRecorder extends EventTarget {
        static isTypeSupported = () => true;
        state = 'inactive';
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          this.dispatchEvent(new Event('stop'));
        }
      };
    });
    return outcomes;
  });
  assert.match(results[0], /recording video from a canvas/);
  assert.match(results[1], /Keep this tab visible/);
  assert.match(results[2], /Keep this tab visible/);
  assert.match(results[3], /supports MP4 or WebM/);
  assert.match(results[4], /Recording denied/);
  assert.match(results[5], /stopped recording before the video was complete/);
  assert.match(results[6], /Keep this tab visible/);
  assert.match(results[7], /produced an empty video/);
}

test('the Pages app charts bundled and collected activity, imports data and exports media', { timeout: 60_000 }, async t => {
  const server = await localServer();
  t.after(() => server.close());
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const entries = [];
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let requests = 0;
  try {
    await context.route('https://api.github.com/**', async route => {
      requests++;
      await collectRoute(route);
    });
    const realSnapshotRequests = [];
    page.on('request', request => {
      if (request.url().endsWith('/data/real.json')) realSnapshotRequests.push(request.url());
    });
    await page.coverage.startJSCoverage({ resetOnNavigation: false });
    await page.goto(origin + '/github-wrapped/');
    await see(page, '#stat-commits', '7,237');
    const missingTooltips = await page.locator(
      'button, a[href], input, select, option, summary, output, .summary article, .insight-card, .insight-ranking li',
    ).evaluateAll(items => items.filter(item => !item.title.trim())
      .map(item => item.id || item.textContent.trim() || item.outerHTML));
    assert.deepEqual(missingTooltips, [], 'each control, option and readout has its own tooltip');
    assert.match(await page.locator('#legend button').first().getAttribute('title'), /highlight.*again/i);
    await page.locator('#speed').evaluate(select => { select.value = '2'; });
    await page.locator('#speed').hover();
    assert.match(await page.locator('#speed').getAttribute('title'), /twice/i);
    await page.locator('#speed').selectOption('1');
    assert.match(await page.locator('#speed').getAttribute('title'), /normal speed/i);

    const project = page.locator('.project-meta');
    assert.equal(await project.getByRole('link', { name: 'GitHub project' }).getAttribute('href'),
      'https://github.com/marcelpetrick/github-wrapped');
    assert.equal(await project.getByRole('link', { name: '@marcelpetrick' }).getAttribute('href'),
      'https://github.com/marcelpetrick');
    const about = project.locator('.project-info');
    assert.equal(await about.isVisible(), false);
    await project.hover();
    await about.waitFor({ state: 'visible' });
    assert.match(await about.textContent(), /public GitHub commits.*JavaScript.*Python.*100%.*runtime line coverage/s);
    const license = about.getByRole('link', { name: 'GPL-3.0-or-later' });
    assert.match(await license.getAttribute('href'), /LICENSE$/);
    await license.hover();
    assert.ok(await about.isVisible());
    await page.locator('#subtitle').hover();
    await about.waitFor({ state: 'hidden' });
    await project.locator('summary').focus();
    await page.keyboard.press('Enter');
    await about.waitFor({ state: 'visible' });
    await page.keyboard.press('Enter');
    await about.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#github-username').inputValue(), 'marcelpetrick');
    const year = page.locator('#github-year');
    assert.equal(await year.inputValue(), '2026');
    assert.deepEqual(realSnapshotRequests, []);
    assert.equal(requests, 0);
    const generate = page.getByRole('button', { name: 'Generate Wrapped' });
    await year.fill('2007');
    await generate.click();
    assert.equal(await year.evaluate(input => input.validity.rangeUnderflow), true);
    await year.fill(String(new Date().getUTCFullYear() + 1));
    await generate.click();
    assert.equal(await year.evaluate(input => input.validity.rangeOverflow), true);
    assert.equal(requests, 0);
    await year.fill('2026');
    await generate.click();
    assert.equal(requests, 0);
    await see(page, '#live-budget', '0 API calls');

    await page.locator('[data-concept-choice="studio"]').click();
    await page.locator('#theme').click();
    await page.locator('#layout').selectOption('centered');
    await page.locator('#scale').selectOption('log');
    await page.locator('#labels').uncheck();
    assert.equal(await page.locator('#chart [data-repository-label]').count(), 0);
    await page.locator('#labels').check();
    await page.locator('#smoothing').uncheck();
    await page.locator('#weeklyGuides').check();
    await changeInput(page, 'minCommits', 100);
    await page.locator('#legend button').first().click();
    await page.locator('#legend button').first().click();
    await changeInput(page, 'startWeek', 50);
    await page.locator('#chart').focus();
    await page.keyboard.press('Home');
    await see(page, '#inspect', 'this week');
    await page.keyboard.press('End');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Escape');
    await page.locator('#play').click();
    await page.waitForFunction(() => document.getElementById('scrub').value !== '0');
    await page.locator('#play').click();
    await page.locator('#restart').click();
    await changeInput(page, 'scrub', 35);
    await page.locator('#full-view').click();
    await changeInput(page, 'scrub', 0);
    await page.locator('#chart').focus();
    await page.keyboard.press('Home');
    assert.ok(await page.locator('#inspect').isHidden());
    await page.locator('#full-view').click();
    const position = await page.locator('#chart').boundingBox();
    await page.mouse.move(position.x + position.width * .74, position.y + position.height * .4);
    await page.mouse.move(position.x, position.y);

    await changeInput(page, 'startWeek', 53);
    await see(page, '#chart-state', 'This range is in the future');
    await changeInput(page, 'startWeek', 1);
    await changeInput(page, 'endWeek', 2);
    await page.locator('#speed').selectOption('2');
    await page.locator('#restart').click();
    await see(page, '#play', '▶');
    await changeInput(page, 'endWeek', 53);
    await changeInput(page, 'topN', '');
    assert.ok(await page.locator('#legend button').count() > 0);
    await changeInput(page, 'topN', 6);
    await page.locator('#theme').click();

    await page.locator('#open-preview').click();
    await page.waitForFunction(() => document.getElementById('preview-image').complete && document.getElementById('preview-image').naturalHeight === 1254);
    await page.locator('#export-style').selectOption('chart');
    await page.waitForFunction(() => document.getElementById('preview-image').naturalHeight === 1060);
    const pngDownload = page.waitForEvent('download');
    await page.locator('#save-png').click();
    assert.match((await pngDownload).suggestedFilename(), /marcelpetrick-2026\.png$/);
    const shared = page.waitForEvent('download');
    await page.locator('#share-file').click();
    assert.match((await shared).suggestedFilename(), /marcelpetrick-2026\.png$/);
    await page.evaluate(() => {
      Object.defineProperty(navigator.clipboard, 'writeText', {
        configurable: true, value: () => Promise.reject(new Error('Permission denied')),
      });
    });
    await page.locator('#copy-post').click();
    await see(page, '#export-status', '@marcelpetrick');
    await page.evaluate(() => { delete navigator.clipboard.writeText; });
    await context.grantPermissions(['clipboard-write'], { origin });
    await page.locator('#copy-post').click();
    await see(page, '#export-status', 'Post text copied');
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'share', { configurable: true, value: () => Promise.reject(new Error('Unavailable')) });
    });
    await page.locator('#share-file').click();
    await see(page, '#export-status', 'Sharing failed');
    await page.locator('#close-preview').click();
    await page.evaluate(() => {
      const prototype = HTMLCanvasElement.prototype;
      window.nativeToBlob = prototype.toBlob;
      prototype.toBlob = callback => callback(null);
    });
    await page.locator('#open-preview').click();
    await see(page, '#export-status', 'could not encode the PNG');
    await page.evaluate(() => {
      HTMLCanvasElement.prototype.toBlob = window.nativeToBlob;
      delete window.nativeToBlob;
    });
    await page.locator('#close-preview').click();

    const exportBounds = await page.evaluate(async () => {
      const { prepareExportFrame } = await import('./web/export.js');
      const dataset = await fetch('data/real.json').then(response => response.json());
      dataset.username = 'W'.repeat(39);
      const paints = [];
      const prototype = CanvasRenderingContext2D.prototype;
      const fillText = prototype.fillText;
      prototype.fillText = function (text, x, y, ...rest) {
        const metrics = this.measureText(text);
        paints.push({
          text,
          left: (x - metrics.actualBoundingBoxLeft) * 1.6,
          right: (x + metrics.actualBoundingBoxRight) * 1.6,
        });
        return fillText.call(this, text, x, y, ...rest);
      };
      try {
        const frame = prepareExportFrame(dataset, { scale: 'sqrt', minCommits: 100 }, {
          composition: 'video', stats: { commits: '7,237', repos: '24', weeks: '37', profileContributions: '9,307' },
        }, 1.6);
        await frame.draw(frame.endWeek);
        return { width: frame.canvas.width, height: frame.canvas.height, paints };
      } finally {
        prototype.fillText = fillText;
      }
    });
    assert.equal(exportBounds.width, 1920);
    assert.equal(exportBounds.height, 1080);
    assert.ok(exportBounds.paints.length >= 5);
    for (const label of exportBounds.paints) {
      assert.ok(label.left >= 96 && label.right <= 1824, label.text + ' must fit the observed centered crop');
    }

    await page.locator('#dataset-source').selectOption('mock');
    await see(page, '#chart-coverage', 'Illustrative data');
    await page.evaluate(() => {
      const prototype = HTMLCanvasElement.prototype;
      const save = prototype.toBlob;
      prototype.toBlob = function (callback, ...args) {
        prototype.toBlob = save;
        return save.call(this, blob => setTimeout(() => callback(blob), 120), ...args);
      };
    });
    await page.locator('#open-preview').click();
    await page.locator('#export-style').selectOption('social');
    await page.waitForFunction(() => document.getElementById('preview-image').naturalHeight === 1254);
    await page.locator('#copy-post').click();
    await see(page, '#export-status', 'Post text copied');
    await importSnapshot(page, JSON.parse(snapshots.real.toString()));
    await page.locator('#export-dialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.getElementById('dataset-source').value === 'imported'
      && !document.getElementById('import').files.length);
    assert.match(await page.locator('#dataset-source option[value="imported"]').getAttribute('title'), /JSON/);
    await page.locator('#import').dispatchEvent('change');
    assert.equal(await page.locator('#dataset-source').inputValue(), 'imported');
    await page.setViewportSize({ width: 640, height: 820 });
    await page.locator('[data-concept-choice="glass"]').click();
    const snapshot = JSON.parse(snapshots.real.toString());
    snapshot.username = 'imported-user';
    snapshot.repositories[0].name = 'Cafe\u0301 日本語 🧑🏽‍💻 '.repeat(10);
    snapshot.repositories[0].fullName = 'fixtures/' + snapshot.repositories[0].name;
    await page.locator('#import').setInputFiles({ name: 'saved.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(snapshot)) });
    await see(page, '#subtitle', 'imported-user');
    const repositoryHint = page.locator('#legend button', { hasText: '日本語' });
    assert.ok((await repositoryHint.getAttribute('title')).startsWith(snapshot.repositories[0].fullName));
    await page.locator('#import').setInputFiles({ name: 'wrong.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await see(page, '#source-status', 'Import failed');
    const jsonDownload = page.waitForEvent('download');
    await page.locator('#download-json').click();
    assert.match((await jsonDownload).suggestedFilename(), /imported-user-2026\.json$/);

    const empty = {
      ...snapshot,
      username: 'no-activity',
      repositories: [],
      weeks: [{ ...snapshot.weeks[0], status: 'unknown' }, ...snapshot.weeks.slice(1)],
    };
    await page.locator('#import').setInputFiles({ name: 'empty.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(empty)) });
    await see(page, '#chart-state', 'No commits observed');
    await see(page, '#insights', 'No commits recorded');
    await page.locator('#chart').focus();
    await page.keyboard.press('Home');
    await see(page, '#inspect', 'Activity unknown');
    const consecutive = {
      ...snapshot,
      repositories: [{ ...snapshot.repositories[0], activityDates: ['2026-03-01', '2026-03-02'] }],
    };
    await page.locator('#import').setInputFiles({ name: 'consecutive.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(consecutive)) });
    await see(page, '#insights', 'None recorded');
    const mixedDates = {
      ...snapshot,
      coverage: { ...snapshot.coverage, status: 'complete', histories: { archived: { status: 'empty' } }, gitHistories: null },
      repositories: [{
        ...snapshot.repositories[0],
        stargazerCount: 1,
        activityDates: ['2026-03-01', '2026-03-03', '2026-02-31', '2026-invalid'],
      }],
    };
    await importSnapshot(page, mixedDates);
    await see(page, '#chart-coverage', 'Public snapshot');
    await see(page, '#insights', '1 public star');
    await see(page, '#insights', '1 day');
    const invalidDates = { ...mixedDates, weeks: [{ start: 'invalid' }, ...mixedDates.weeks.slice(1)] };
    await importSnapshot(page, invalidDates);
    await see(page, '#source-status', 'Import failed');
    await page.evaluate(() => {
      window.nativeText = File.prototype.text;
      File.prototype.text = () => new Promise(resolve => { window.completeImport = resolve; });
    });
    await importSnapshot(page, mixedDates);
    await page.locator('#dataset-source').selectOption('real');
    await page.evaluate(snapshot => {
      File.prototype.text = window.nativeText;
      window.completeImport(JSON.stringify(snapshot));
    }, mixedDates);
    assert.equal(await page.locator('#dataset-source').inputValue(), 'real');
    assert.equal(await page.locator('#source-status').textContent(), '');
    const username = page.locator('#github-username');
    await username.fill('invalid..name');
    await generate.click();
    await see(page, '#live-progress', 'Enter a GitHub username');
    await username.fill('unknown-user');
    await generate.click();
    await see(page, '#live-progress', 'could not find');
    await username.fill('limited-user');
    await generate.click();
    await see(page, '#live-progress', 'public API request limit');
    await see(page, '#live-progress', 'resets around');
    await username.fill('fixture-user');
    await generate.click();
    await see(page, '#subtitle', 'fixture-user');
    assert.match(await page.locator('#dataset-source option[value="live"]').getAttribute('title'), /browser/i);
    await see(page, '#stat-commits', '3');
    await see(page, '#insights', 'night-garden');
    await see(page, '#live-budget', '4 API calls used');
    const previousRequests = requests;
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    await see(page, '#live-budget', '0 API calls');
    assert.equal(requests, previousRequests);

    await year.fill('2025');
    await generate.click();
    await see(page, '#live-progress', 'Showing browser results');
    assert.equal(await page.locator('#stat-commits').textContent(), '2');
    assert.equal(await page.locator('#year').textContent(), '2025');
    assert.equal(requests, previousRequests + 4);
    await year.fill('2026');
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    assert.equal(await page.locator('#stat-commits').textContent(), '3');
    assert.equal(await page.locator('#year').textContent(), '2026');
    assert.equal(requests, previousRequests + 4);
    await year.fill('2025');
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    assert.equal(await page.locator('#stat-commits').textContent(), '2');
    assert.equal(requests, previousRequests + 4);

    await username.fill('marcelpetrick');
    await generate.click();
    await see(page, '#live-progress', 'Showing browser results for @marcelpetrick');
    assert.equal(await page.locator('#year').textContent(), '2025');
    assert.equal(await page.locator('#stat-commits').textContent(), '2');
    assert.equal(requests, previousRequests + 8);
    await year.fill('2026');
    await generate.click();
    await see(page, '#stat-commits', '7,237');
    await see(page, '#live-budget', '0 API calls');
    assert.equal(requests, previousRequests + 8);
    await username.fill('fixture-user');
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    assert.equal(await page.locator('#stat-commits').textContent(), '3');

    const priorScanWaiting = Promise.withResolvers();
    const resumePriorScan = Promise.withResolvers();
    const searchRoute = '**/search/commits?*';
    await context.route(searchRoute, async route => {
      assert.match(new URL(route.request().url()).searchParams.get('q'), /author-date:2025-/);
      priorScanWaiting.resolve();
      await resumePriorScan.promise;
      await collectRoute(route).catch(() => {});
    });
    await year.fill('2025');
    await page.locator('#live-refresh').click();
    await priorScanWaiting.promise;
    await year.fill('2026');
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    resumePriorScan.resolve();
    await context.unroute(searchRoute);
    assert.equal(await page.locator('#year').textContent(), '2026');
    assert.equal(await page.locator('#stat-commits').textContent(), '3');

    await page.locator('#live-clear').click();
    await see(page, '#live-progress', 'Removed');
    await page.locator('#live-refresh').click();
    await see(page, '#live-progress', 'Showing browser results');
    assert.ok(requests > previousRequests);
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('github-wrapped:'));
      const cache = JSON.parse(localStorage.getItem(key));
      cache['2026:fixture-user'].dataset.coverage.rateLimit = { resetAt: '2026-01-01T00:00:00Z' };
      localStorage.setItem(key, JSON.stringify(cache));
    });
    await generate.click();
    await see(page, '#live-progress', 'saved result');
    assert.doesNotMatch(await page.locator('#live-progress').textContent(), /resets around/);
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('github-wrapped:'));
      localStorage.setItem(key, '{');
    });
    await username.fill('fixture-user');
    await generate.click();
    await see(page, '#live-progress', 'Showing browser results');
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.startsWith('github-wrapped:'));
      const cache = JSON.parse(localStorage.getItem(key));
      cache['2026:fixture-user'].dataset = {};
      localStorage.setItem(key, JSON.stringify(cache));
      const prototype = Storage.prototype;
      window.nativeSetItem = prototype.setItem;
      prototype.setItem = () => { throw new DOMException('Storage full', 'QuotaExceededError'); };
    });
    await generate.click();
    await see(page, '#live-progress', 'Showing browser results');
    await page.evaluate(() => {
      Storage.prototype.setItem = window.nativeSetItem;
      delete window.nativeSetItem;
      const key = Object.keys(localStorage).find(key => key.startsWith('github-wrapped:'));
      localStorage.setItem(key, '[]');
    });
    await generate.click();
    await see(page, '#live-progress', 'Showing browser results');

    const workerWaiting = Promise.withResolvers();
    const finishWorker = Promise.withResolvers();
    let pendingRequests = 0;
    await context.route('**/users/slow-user', async route => {
      pendingRequests++;
      workerWaiting.resolve();
      await finishWorker.promise;
      await route.fulfill({ json: { id: 21, login: 'slow-user', type: 'User' } }).catch(() => {});
    });
    await username.fill('slow-user');
    await generate.click();
    await workerWaiting.promise;
    await generate.click();
    assert.equal(pendingRequests, 1);
    await page.locator('#live-cancel').click();
    await see(page, '#live-progress', 'cancelled');
    finishWorker.resolve();
    await context.unroute('**/users/slow-user');

    await page.evaluate(() => {
      window.nativeWorker = Worker;
      window.Worker = class QueuedWorker extends EventTarget {
        postMessage() {}
        terminate() {
          queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', {
            data: {
              type: 'progress',
              progress: { message: 'Progress from a cancelled scan', requests: 1, requestBudget: 40 },
            },
          })));
        }
      };
    });
    await username.fill('queued-user');
    await generate.click();
    await page.locator('#live-cancel').click();
    assert.match(await page.locator('#live-progress').textContent(), /cancelled/i);
    assert.doesNotMatch(await page.locator('#live-progress').textContent(), /Progress/);
    await page.evaluate(() => {
      window.Worker = window.nativeWorker;
      delete window.nativeWorker;
    });

    await page.evaluate(() => {
      window.nativeWorker = Worker;
      window.Worker = class {
        constructor() { throw new DOMException('Worker blocked', 'SecurityError'); }
      };
    });
    await username.fill('worker-unavailable');
    await generate.click();
    await see(page, '#live-progress', 'This browser could not start collection');
    await page.evaluate(() => {
      window.Worker = window.nativeWorker;
      delete window.nativeWorker;
    });
    await context.route('**/web/collect-worker.js', route => route.fulfill({
      contentType: 'text/javascript',
      body: "self.onmessage = () => self.postMessage({ type: 'result', dataset: {} });",
    }));
    await generate.click();
    await see(page, '#live-progress', 'data that could not be displayed');
    await context.unroute('**/web/collect-worker.js');
    await context.route('**/web/collect-worker.js', route => route.fulfill({ status: 503 }));
    await generate.click();
    await see(page, '#live-progress', 'Reload the page and try again');

    await page.locator('#dataset-source').selectOption('real');
    await see(page, '#stat-commits', '7,237');
    await page.evaluate(() => {
      window.nativeRecorder = MediaRecorder;
      window.MediaRecorder = undefined;
    });
    await page.locator('#render-video').click();
    await see(page, '#video-status', 'recording video from a canvas');
    await page.evaluate(() => {
      window.MediaRecorder = window.nativeRecorder;
      delete window.nativeRecorder;
    });
    await page.locator('#render-video').click();
    await page.getByRole('button', { name: 'Cancel video' }).click();
    await see(page, '#video-status', 'cancelled');
    await page.locator('#speed').selectOption('2');
    const video = page.waitForEvent('download', { timeout: 12_000 });
    await page.locator('#render-video').click();
    assert.match((await video).suggestedFilename(), /marcelpetrick-2026\.(mp4|webm)$/);
    await page.evaluate(() => {
      const nativeSupport = MediaRecorder.isTypeSupported;
      window.nativeRecordingSupport = nativeSupport;
      MediaRecorder.isTypeSupported = type => type.startsWith('video/webm') && nativeSupport.call(MediaRecorder, type);
    });
    await changeInput(page, 'startWeek', 49);
    await changeInput(page, 'endWeek', 51);
    const webm = page.waitForEvent('download', { timeout: 9_000 });
    await page.locator('#render-video').click();
    assert.match((await webm).suggestedFilename(), /marcelpetrick-2026\.webm$/);
    await page.evaluate(() => {
      MediaRecorder.isTypeSupported = window.nativeRecordingSupport;
      delete window.nativeRecordingSupport;
    });
    await checkRecorderFailures(page);

    entries.push(...await page.coverage.stopJSCoverage());
    await page.coverage.startJSCoverage();
    await page.goto(origin + '/github-wrapped/?data=mock&concept=studio&palette=aurora&layout=centered');
    await see(page, '#chart-coverage', 'Illustrative data');
    assert.equal(await page.locator('#palette').inputValue(), 'aurora');
    assert.equal(await page.locator('#layout').inputValue(), 'centered');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('#play').click();
    await see(page, '#week-label', 'Full year');
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    entries.push(...await page.coverage.stopJSCoverage());
    await page.coverage.startJSCoverage();
    await page.goto(origin + '/github-wrapped/?unembedded=1');
    await see(page, '#stat-commits', '7,237');
    assert.ok(realSnapshotRequests.length > 0);

    const waiting = Promise.withResolvers();
    const finish = Promise.withResolvers();
    await page.route('**/data/mock.json', async route => {
      waiting.resolve();
      await finish.promise;
      await route.fulfill({ status: 503 });
    });
    await page.locator('#dataset-source').selectOption('mock');
    await waiting.promise;
    await page.locator('#dataset-source').selectOption('real');
    const failed = page.waitForResponse('**/data/mock.json');
    finish.resolve();
    await failed;
    assert.equal(await page.locator('#source-status').textContent(), '');
    await page.unroute('**/data/mock.json');

    await page.route('**/data/mock.json', route => route.fulfill({ status: 503 }));
    await page.locator('#dataset-source').selectOption('mock');
    await see(page, '#source-status', 'Local snapshot unavailable');
    assert.equal(await page.locator('#dataset-source').inputValue(), 'real');

    await page.route('**/data/real.json', route => route.fulfill({ status: 503 }));
    entries.push(...await page.coverage.stopJSCoverage());
    await page.coverage.startJSCoverage();
    await page.goto(origin + '/github-wrapped/?unembedded=1');
    await see(page, '#chart-state', 'Local snapshot unavailable');
    await page.locator('details.settings summary').click();
    await page.locator('#scale').selectOption('log');
    await page.locator('#play').click();
    await page.locator('#restart').click();
    await page.locator('#full-view').click();
    await changeInput(page, 'scrub', 0);
    await page.locator('#chart').hover();
    await page.locator('#chart').focus();
    await page.keyboard.press('Home');
    for (const id of ['open-preview', 'render-video', 'share-file']) {
      await page.locator('#' + id).dispatchEvent('click');
    }
    assert.ok(await page.locator('#export-dialog').isHidden());
    assert.deepEqual(errors, []);
  } finally {
    entries.push(...await page.coverage.stopJSCoverage());
    const report = process.env.WRAPPED_UI_COVERAGE;
    if (report) await writeFile(report, JSON.stringify(entries));
    await browser.close();
  }
});
