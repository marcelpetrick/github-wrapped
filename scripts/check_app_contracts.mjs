// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const { Window } = await import(process.env.WRAPPED_HAPPY_DOM_MODULE
  ? pathToFileURL(process.env.WRAPPED_HAPPY_DOM_MODULE).href : 'happy-dom');

const window = new Window({ url: 'https://wrapped.test/github-wrapped/?concept=studio&palette=aurora&layout=centered' });
const { document, Event, KeyboardEvent, SVGElement } = window;
const originalHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');
document.write(originalHtml.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '').replace(/<link\b[^>]*>/gi, ''));
document.body.append(Object.assign(document.createElement('script'), { id: 'bundled-snapshot', type: 'application/json' }));
const node = id => document.getElementById(id);
const read = id => node(id).textContent;
const fire = (id, name) => node(id).dispatchEvent(new Event(name, { bubbles: true, cancelable: true }));
const input = (id, value) => {
  node(id).value = value;
  fire(id, 'input');
};
const clicks = id => node(id).click();
const tick = () => new Promise(resolve => setImmediate(resolve));
const submitted = [];
const workers = [];
const stored = new Map();
const downloads = [];
const clipboard = [];
let requested = [];
let fetchResponse;
let allowStorage = true;
let mockShare = false;
let png = new Blob(['image']);
let nativeShareError;
let clipboardDenied = false;
let heldPng;
let now = Date.parse('2026-03-01T00:00:00Z');
let frameId = 0;
const callbacks = new Map();
const snapshots = {};
function observe(name) {
  const clean = document.documentElement.outerHTML
    .replace(/blob:[^"< ]+/g, 'blob:fixture')
    .replace(/(id="github-year"[^>]+max=")\d+"/g, '$1current-year"');
  snapshots[name] = createHash('sha256').update(clean).digest('hex');
}

class Worker extends EventTarget {
  constructor(url, options) {
    super();
    assert.match(url.pathname, /\/web\/collect-worker\.js$/);
    assert.deepEqual(options, { type: 'module' });
    workers.push(this);
  }
  postMessage(data) { submitted.push(data); }
  terminate() { this.terminated = true; }
  message(data) { this.dispatchEvent(new globalThis.MessageEvent('message', { data })); }
}
const media = new Map();
for (const query of ['(max-width: 640px)', '(prefers-reduced-motion: reduce)']) {
  media.set(query, Object.assign(new EventTarget(), { matches: false }));
}
Object.assign(globalThis, {
  document, Worker,
  Option: function (text, value) { return Object.assign(document.createElement("option"), { textContent: text, value }); },
  location: window.location,
  matchMedia(query) {
    assert.ok(media.has(query), query);
    return media.get(query);
  },
  innerHeight: 900,
  innerWidth: 1200,
  localStorage: {
    getItem(key) { assert.ok(allowStorage); return stored.get(key); },
    setItem(key, value) { assert.ok(allowStorage); stored.set(key, value); },
  },
  DOMPoint: class {
    constructor(x, y) { this.x = x; this.y = y; }
    matrixTransform() { return this; }
  },
  XMLSerializer: window.XMLSerializer,
  Image: class { async decode() {} },
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  fetch: async url => {
    requested.push(url);
    return fetchResponse;
  },
  requestAnimationFrame: callback => { callbacks.set(++frameId, callback); return frameId; },
  cancelAnimationFrame: id => callbacks.delete(id),
  HTMLCanvasElement: window.HTMLCanvasElement,
});
Object.defineProperty(globalThis, 'navigator', { value: {
  canShare: () => mockShare,
  async share(options) {
    if (nativeShareError) throw nativeShareError;
    assert.equal(options.files[0].name, 'github-wrapped-marcelpetrick-2026.png');
    assert.equal(options.files[0].type, 'image/png');
    clipboard.push(options.text);
  },
  clipboard: { async writeText(text) {
    if (clipboardDenied) throw new Error('Clipboard unavailable');
    clipboard.push(text);
  } },
} });
Date.now = () => now;
const ctx = {
  measureText: text => ({ width: text.length * 7 }),
  scale() {}, fillRect() {}, fillText() {}, beginPath() {}, arc() {}, fill() {}, drawImage() {},
};
window.HTMLCanvasElement.prototype.getContext = () => ctx;
window.HTMLCanvasElement.prototype.toBlob = callback => {
  if (heldPng) heldPng.push(callback);
  else callback(png);
};
window.HTMLAnchorElement.prototype.click = function () { downloads.push(this.download); };
SVGElement.prototype.getScreenCTM = () => ({ inverse: () => ({}) });

const fixture = {
  schemaVersion: 1, year: 2026, username: 'marcelpetrick', kind: 'public',
  coverage: { summary: 'Incomplete snapshot.', status: 'partial', requestsMade: 9,
    histories: { alpha: { status: 'complete' }, beta: { status: 'partial' } },
    profileContributions: { total: 24 }, privateActivity: 'unavailable' },
  weeks: [
    { start: '2026-01-01', end: '2026-01-04', status: 'partial' },
    { start: '2026-01-05', end: '2026-01-11', status: 'covered' },
    { start: '2026-01-12', end: '2026-01-18', status: 'unknown' },
    { start: '2026-01-19', end: '2026-01-25', status: 'future' },
  ],
  repositories: [
    { id: '1', name: 'Café', fullName: 'wrapped/Café', total: 8, counts: [3, 5, null, null] },
    { id: '2', name: '🧑🏽‍🚀', fullName: 'wrapped/rocket', total: 5, counts: [5, 0, null, null] },
  ],
};
node('bundled-snapshot').textContent = JSON.stringify(fixture);
await import('../web/app.js');
observe('initial');

assert.equal(read('stat-commits'), '13');
assert.equal(read('stat-weeks'), '2');
assert.equal(read('stat-repos'), '2');
assert.equal(read('stat-profile-contributions'), '24');
assert.equal(node('profile-stat').hidden, false);
assert.equal(read('week-label'), 'Full year');
assert.deepEqual(requested, []);
assert.equal(read('chart-caption'), 'Weekly commits · ribbon heights use a transformed scale');
assert.equal(read('chart-coverage'), 'Partial public snapshot · Full commit total unknown · 1 of 2 discovered repository histories complete · Shaded bands indicate future weeks');
assert.match(read('coverage'), /^Incomplete snapshot\. Anonymous private activity is unavailable\. GitHub’s profile total can include issues/);
assert.match(read('subtitle'), /@marcelpetrick’s public/);
assert.equal(document.body.dataset.concept, 'studio');
assert.equal(node('palette').value, 'aurora');
assert.equal(node('layout').value, 'centered');
node('speed').value = '2';
fire('speed', 'pointerenter');
assert.match(node('speed').title, /twice the normal speed/);
node('speed').value = '1';
fire('speed', 'input');
assert.match(node('speed').title, /at normal speed/);
document.querySelector('[data-concept-choice="glass"]').click();
assert.equal(document.body.dataset.concept, 'glass');
assert.equal(node('settings').open, false);
clicks('theme');
assert.equal(document.documentElement.dataset.theme, 'light');
assert.equal(node('theme').getAttribute('aria-label'), 'Switch to dark mode');
observe('light');
node('legend').firstElementChild.click();
assert.equal(node('legend').firstElementChild.getAttribute('aria-pressed'), 'true');
observe('highlight');
node('legend').firstElementChild.click();
assert.equal(node('legend').firstElementChild.getAttribute('aria-pressed'), 'false');
input('topN', '1');
assert.equal(read('visible-totals'), '10 shown · 13 collected in the selected weeks · 13 in the full-year snapshot');
observe('limit');
input('startWeek', '4');
assert.equal(read('chart-state'), 'This range is in the future.');
input('startWeek', '3');
input('endWeek', '3');
assert.equal(read('chart-state'), 'No commits observed in this range. Coverage is incomplete.');
input('startWeek', '1');
input('endWeek', '4');
input('scale', 'linear');
input('minCommits', '999999');
assert.equal(read('chart-state'), 'No repositories match these filters.');
assert.equal(node('chart-state').hidden, false);
observe('filtered');
input('minCommits', '');
input('topN', '1.9');
input('opacity', '.41');
media.get('(max-width: 640px)').matches = true;
media.get('(max-width: 640px)').dispatchEvent(new globalThis.Event('change'));
assert.equal(node('chart').getAttribute('viewBox'), '0 0 660 450');
observe('mobile');
media.get('(max-width: 640px)').matches = false;
media.get('(max-width: 640px)').dispatchEvent(new globalThis.Event('change'));
assert.equal(read('chart-caption'), 'Weekly commits by repository');

node('chart').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', cancelable: true }));
assert.equal(node('inspect').hidden, false);
assert.match(read('inspect-announcement'), /Partial coverage · 5 shown of 8 recorded/);
observe('inspect');
node('chart').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', cancelable: true }));
assert.match(read('inspect-announcement'), /Future week/);
node('chart').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
assert.match(read('inspect-announcement'), /Activity unknown/);
observe('inspect unknown');
node('chart').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }));
observe('inspect covered');
node('chart').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
assert.equal(read('inspect-announcement'), '');
input('scrub', '0');
assert.equal(read('week-label'), 'Start');
clicks('play');
assert.equal(node('play').getAttribute('aria-label'), 'Pause year');
function frame(timestamp) {
  const [id, fn] = callbacks.entries().next().value;
  callbacks.delete(id);
  fn(timestamp);
}
frame(0);
frame(10_000);
assert.equal(node('play').getAttribute('aria-label'), 'Play year');
assert.equal(read('week-label'), 'Full year');
clicks('restart');
assert.equal(read('week-label'), 'Start');
clicks('full-view');
assert.equal(read('week-label'), 'Full year');
media.get('(prefers-reduced-motion: reduce)').matches = true;
input('scrub', '0');
clicks('play');
assert.equal(read('week-label'), 'Full year');
assert.equal(callbacks.size, 0);
media.get('(prefers-reduced-motion: reduce)').matches = false;
input('startWeek', '2');
clicks('restart');
frame(0);
frame(700);
observe('playback');
input('endWeek', '2');
assert.equal(callbacks.size, 0);
input('startWeek', '1');
input('endWeek', '4');
clicks('full-view');
clicks('download-json');
assert.equal(downloads.at(-1), 'github-wrapped-marcelpetrick-2026.json');

clicks('open-preview');
await tick();
assert.match(node('preview-image').src, /^blob:/);
assert.equal(node('save-png').disabled, false);
assert.equal(node('export-dialog').open, true);
observe('preview');
clicks('save-png');
assert.equal(downloads.at(-1), 'github-wrapped-marcelpetrick-2026.png');
clicks('share-file');
await tick();
assert.equal(read('export-status'), 'Image downloaded. Attach it to your post.');
mockShare = true;
clicks('share-file');
await tick();
assert.equal(clipboard.at(-1), '@marcelpetrick’s 2026 on GitHub (partial public snapshot). Explore GitHub Wrapped at https://marcelpetrick.github.io/github-wrapped/');
nativeShareError = new Error('share failed');
clicks('share-file');
await tick();
assert.match(read('export-status'), /Sharing failed/);
clicks('copy-post');
await tick();
assert.equal(read('export-status'), 'Post text copied.');
clipboardDenied = true;
clicks('copy-post');
await tick();
assert.match(read('export-status'), /^@marcelpetrick’s 2026 on GitHub/);
clipboardDenied = false;
nativeShareError = Object.assign(new Error('Cancelled'), { name: 'AbortError' });
clicks('share-file');
await tick();
assert.match(read('export-status'), /^@marcelpetrick’s 2026 on GitHub/);
observe('share cancelled');
heldPng = [];
node('export-style').value = 'chart';
fire('export-style', 'change');
await tick();
assert.equal(heldPng.length, 1);
assert.equal(node('save-png').disabled, true);
assert.equal(node('preview-image').hasAttribute('src'), false);
clicks('close-preview');
node('export-dialog').dispatchEvent(new Event('close'));
heldPng[0](new Blob(['late']));
heldPng = undefined;
await tick();
assert.equal(node('preview-image').hasAttribute('src'), false);
assert.equal(node('export-dialog').open, false);
png = null;
clicks('share');
await tick();
assert.equal(read('export-status'), 'The browser could not encode the PNG.');
assert.equal(node('save-png').disabled, true);
clicks('close-preview');
clicks('render-video');
await tick();
assert.equal(read('video-status'), 'Try a browser that supports recording video from a canvas.');
assert.equal(read('render-video'), 'Render video');
globalThis.MediaRecorder = class extends EventTarget {
  static isTypeSupported = type => type.startsWith('video/mp4');
  constructor(_stream, { mimeType }) {
    super();
    this.mimeType = mimeType;
    this.state = 'inactive';
  }
  start() { this.state = 'recording'; }
  stop() {
    this.state = 'inactive';
    this.dispatchEvent(new globalThis.MessageEvent('dataavailable', { data: new Blob(['video'], { type: this.mimeType }) }));
    this.dispatchEvent(new globalThis.Event('stop'));
  }
};
window.HTMLCanvasElement.prototype.captureStream = () => ({ getTracks: () => [] });
const renderTitle = node('render-video').title;
clicks('render-video');
await tick();
assert.equal(read('render-video'), 'Cancel video');
assert.match(node('render-video').title, /stop rendering/i);
assert.match(read('video-status'), /Rendering the selected weeks/);
clicks('render-video');
await tick();
assert.equal(read('video-status'), 'Video rendering cancelled.');
assert.equal(node('render-video').title, renderTitle);
if (callbacks.size) {
  frame(performance.now() + 50_000);
  await tick();
}
clicks('render-video');
await tick();
frame(performance.now() + 50_000);
await tick();
assert.equal(downloads.at(-1), 'github-wrapped-marcelpetrick-2026.mp4');
assert.equal(read('video-status'), 'MP4 downloaded.');
observe('video finished');

async function loadImport(value) {
  Object.defineProperty(node('import'), 'files', { configurable: true, value: [{ text: async () => JSON.stringify(value) }] });
  fire('import', 'change');
  await tick();
}
const invalid = [
  null, { schemaVersion: 2 },
  ...[
    { schemaVersion: 0 }, { username: 1 }, { year: '2026' }, { kind: 'private' }, { coverage: {} }, { weeks: [] },
    { weeks: Array(55).fill(fixture.weeks[0]) }, { weeks: [{ ...fixture.weeks[0], start: '2026-02-31' }] },
    { weeks: [...fixture.weeks].reverse() }, { weeks: [{ ...fixture.weeks[0], status: 'invalid' }] },
    { repositories: null }, { repositories: [null] },
    ...[
      { id: null }, { name: 7 }, { fullName: 7 }, { total: -1 }, { total: 1.5 },
      { total: 10 }, { counts: [1] }, { counts: [2, -1, null, null] }, { counts: [2, 1, null, 2] },
    ].map(fields => ({ repositories: [{ ...fixture.repositories[0], ...fields }] })),
    { repositories: [fixture.repositories[0], fixture.repositories[0]] },
  ].map(fields => ({ ...fixture, ...fields })),
];
for (const value of invalid) {
  await loadImport(value);
  assert.match(read('source-status'), /^Import failed\. Choose a GitHub Wrapped JSON file using schema version 1\.$/);
  assert.equal(node('dataset-source').value, 'real');
}
await loadImport({ ...fixture, kind: 'mock', username: 'imported' });
assert.equal(node('dataset-source').value, 'imported', read('source-status'));
assert.equal(read('chart-coverage'), 'Illustrative data · Shaded bands indicate future weeks');
assert.equal(read('stat-commits-label'), 'Illustrative commits');
observe('import');
fetchResponse = { ok: false };
node('dataset-source').value = 'mock';
fire('dataset-source', 'change');
await tick();
assert.deepEqual(requested, ['data/mock.json']);
assert.equal(node('dataset-source').value, 'imported', read('source-status'));
assert.match(read('source-status'), /Local snapshot unavailable/);
fetchResponse = { ok: true, json: async () => ({ ...fixture, kind: 'mock', username: 'example' }) };
node('dataset-source').value = 'mock';
fire('dataset-source', 'change');
await tick();
assert.equal(node('dataset-source').value, 'mock');
observe('illustrative');
clipboardDenied = true;
clicks('copy-post');
await tick();
assert.match(read('export-status'), /^An illustration of GitHub Wrapped\./);
clipboardDenied = false;
await loadImport({ ...fixture, kind: 'public', coverage: { ...fixture.coverage, status: 'complete',
  gitHistories: { first: { status: 'empty' }, second: { status: 'complete' } }, profileContributions: { total: -1 },
} });
assert.equal(node('profile-stat').hidden, true);
assert.match(read('chart-coverage'), /^Public snapshot · Shaded bands/);
observe('complete');

function submit(username, year = 2026) {
  input('github-username', username);
  input('github-year', String(year));
  fire('wrapped-form', 'submit');
}
submit('  @MARCELPETRICK  ');
assert.equal(read('live-budget'), '0 API calls · Used the bundled snapshot');
assert.equal(node('dataset-source').value, 'real');
for (const name of ['', 'a--z', '-invalid', 'unëqual', 'x'.repeat(40)]) {
  submit(name);
  assert.match(read('live-progress'), /up to 39 letters/);
}
submit(' @Fixture-User ', 2025);
assert.deepEqual(submitted, [{ username: 'fixture-user', year: 2025 }]);
assert.equal(read('live-progress'), 'Checking GitHub for @fixture-user · 2025…');
assert.equal(node('live-cancel').hidden, false);
observe('collecting');
fire('wrapped-form', 'submit');
assert.equal(submitted.length, 1);
const result = { ...fixture, username: 'Fixture-User', year: 2025 };
workers.at(-1).message({ type: 'progress', progress: { message: 'Collecting', requests: 9, requestBudget: 52, remaining: 15, bucket: 'core' } });
assert.equal(read('live-progress'), 'Collecting');
assert.equal(read('live-budget'), '9 API calls started · 43 scan requests left · GitHub reported 15 core requests left');
workers.at(-1).message({ type: 'result', dataset: result });
assert.equal(read('live-budget'), '9 API calls used');
assert.equal(read('live-progress'), 'Showing browser results for @Fixture-User · 2025. Coverage is partial.');
assert.equal(node('dataset-source').value, 'live');
assert.equal(node('github-username').value, 'Fixture-User');
assert.equal(node('live-cancel').hidden, true);
assert.equal(node('live-clear').hidden, false);
assert.equal(node('live-refresh').hidden, false);
assert.ok(workers.at(-1).terminated);
assert.deepEqual([...stored.keys()], ['github-wrapped:1:browser-rest-v1']);
observe('collected');

submit('fixture-user', 2025);
assert.equal(read('live-budget'), '0 API calls · Used the saved result');
observe('saved');
assert.equal(submitted.length, 1);
clicks('live-refresh');
assert.equal(submitted.length, 2);
clicks('live-cancel');
assert.equal(read('live-progress'), 'Collection cancelled.');
assert.ok(workers.at(-1).terminated);
workers.at(-1).message({ type: 'result', dataset: { ...result, username: 'stale' } });
assert.equal(read('live-progress'), 'Collection cancelled.');
clicks('live-clear');
assert.equal(read('live-progress'), 'Removed the saved browser result for @fixture-user · 2025.');
submit('fixture-user', 2025);
assert.equal(submitted.length, 3);
workers.at(-1).dispatchEvent(new globalThis.Event('error'));
assert.match(read('live-progress'), /Reload the page and try again/);
submit('fixture-user', 2026);
assert.equal(submitted.length, 4);
workers.at(-1).message({ type: 'progress', progress: { message: 'Retrying', requests: 1, requestBudget: 52 } });
assert.equal(read('live-budget'), '1 API calls started · 51 scan requests left');
workers.at(-1).message({ type: 'error', message: 'Quota hit.', resetAt: new Date(now + 600_000).toISOString() });
assert.match(read('live-progress'), /^Quota hit\. GitHub’s rate limit resets around /);
assert.equal(read('live-budget'), '1 API calls started · 51 scan requests left');
submit('fixture-user', 2026);
workers.at(-1).message({ type: 'result', dataset: {} });
assert.match(read('live-progress'), /could not be displayed/);
allowStorage = false;
submit('fixture-user', 2025);
workers.at(-1).message({ type: 'result', dataset: result });
assert.match(read('live-progress'), /Showing browser results/);
allowStorage = true;
for (const handle of ['one', 'two', 'three', 'four', 'five', 'six']) {
  submit(handle);
  workers.at(-1).message({ type: 'result', dataset: { ...fixture, username: handle } });
}
const key = 'github-wrapped:1:browser-rest-v1';
assert.deepEqual(Object.keys(JSON.parse(stored.get(key))), ['2026:two', '2026:three', '2026:four', '2026:five', '2026:six']);
now += 24 * 60 * 60 * 1000;
submit('six');
assert.equal(read('live-progress'), 'Checking GitHub for @six · 2026…');
observe('expired');
document.documentElement.innerHTML = originalHtml.match(/<html[^>]*>([\s\S]*)<\/html>/i)[1]
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
  .replace(/<link\b[^>]*>/gi, '');
document.body.append(Object.assign(document.createElement('script'), { id: 'bundled-snapshot', type: 'application/json' }));
Object.defineProperty(globalThis, 'location', { value: { search: '?data=mock&palette=invalid&layout=invalid' }, configurable: true });
fetchResponse = { ok: false };
await import('../web/app.js?empty');
await tick();
assert.equal(requested.at(-1), 'data/mock.json');
assert.match(read('chart-state'), /^Local snapshot unavailable/);
assert.equal(node('chart-state').hidden, false);
assert.equal(node('open-preview').disabled, true);
assert.equal(node('download-json').disabled, true);
clicks('play');
clicks('restart');
clicks('full-view');
fire('open-preview', 'click');
fire('render-video', 'click');
observe('initial failure');
if (process.env.WRAPPED_RECORD_FIXTURES) {
  console.log(JSON.stringify(snapshots, null, 2));
} else {
  assert.deepEqual(snapshots, JSON.parse(await readFile(new URL('./app-contracts.json', import.meta.url), 'utf8')));
}
await window.happyDOM.abort();
