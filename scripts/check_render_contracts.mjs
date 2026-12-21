// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { makeChart, palettes } from '../web/chart.js';
import { createPng, prepareExportFrame } from '../web/export.js';
import { renderInsights } from '../web/insights.js';
import { createTimelineVideo } from '../web/video.js';

const { parseHTML } = await import(process.env.WRAPPED_LINKEDOM_MODULE
  ? pathToFileURL(process.env.WRAPPED_LINKEDOM_MODULE).href : 'linkedom');

const { document, Event, XMLSerializer } = parseHTML('<html><body></body></html>');
const createElement = document.createElement.bind(document);
const drawings = [];
const colorProperties = new Map([
  ['--bg', '#132323'], ['--text', '#eeeeee'], ['--muted', '#bbccdd'],
  ['--accent', '#aadfee'], ['--chart-glow', 'rgba(255,255,255,.2)'],
]);
let videoMode = 'mp4';
let recordingError;
let videoFrames = 0;
let imageDecodes = 0;
let stopCount = 0;
let onStart;
let emitChunks = true;
let runFrames = true;
let fallbackType = false;

class Point {
  constructor(x, y) { this.x = x; this.y = y; }
  matrixTransform() { return this; }
}

let pngBlob = new Blob(['image'], { type: 'image/png' });

class Recorder extends EventTarget {
  static isTypeSupported(type) { return type.startsWith('video/' + videoMode); }
  constructor(stream, options) {
    super();
    this.state = 'inactive';
    this.mimeType = options.mimeType;
    assert.equal(options.videoBitsPerSecond, 6_000_000);
    assert.ok(stream.getTracks().length);
  }
  start() {
    if (recordingError) throw recordingError;
    this.state = 'recording';
    onStart?.(this);
  }
  stop() {
    this.state = 'inactive';
    this.dispatchEvent(new MessageEvent('dataavailable', { data: new Blob([]) }));
    if (emitChunks) {
      this.dispatchEvent(new MessageEvent('dataavailable', { data: new Blob(['output'], { type: fallbackType ? '' : this.mimeType }) }));
    }
    this.dispatchEvent(new globalThis.Event('stop'));
  }
}

function createCanvas() {
  const commands = [];
  drawings.push(commands);
  const context = {
    measureText(text) { return { width: Array.from(text).length * 9 }; },
    fillRect(...args) { commands.push(['rect', this.fillStyle, this.globalAlpha, ...args]); },
    fillText(...args) { commands.push(['text', this.font, this.fillStyle, this.textAlign, ...args]); },
    drawImage(_source, ...args) { commands.push(['image', ...args]); },
    scale(...args) { commands.push(['scale', ...args]); },
    createRadialGradient(...args) {
      commands.push(['radial', ...args]);
      return { addColorStop(...stop) { commands.push(['stop', ...stop]); } };
    },
    beginPath() { commands.push(['begin']); },
    arc(...args) { commands.push(['arc', ...args]); },
    fill() { commands.push(['fill', this.fillStyle]); },
  };
  return Object.assign(Object.create(HTMLCanvasElement.prototype), {
    getContext(type) { assert.equal(type, '2d'); return context; },
    toBlob(callback, type) { assert.equal(type, 'image/png'); callback(pngBlob); },
  });
}

globalThis.document = document;
globalThis.DOMPoint = Point;
globalThis.getComputedStyle = () => ({ getPropertyValue: key => colorProperties.get(key) ?? '' });
globalThis.XMLSerializer = XMLSerializer ?? class { serializeToString(svg) { return svg.toString(); } };
globalThis.Image = class { async decode() { imageDecodes++; } };
globalThis.MediaRecorder = Recorder;
globalThis.HTMLCanvasElement = class {
  captureStream(frameRate) {
    assert.equal(frameRate, 30);
    return { getTracks: () => [{ stop() { stopCount++; } }] };
  }
};
Object.defineProperty(globalThis, "performance", { value: { now: () => 0 } });
globalThis.requestAnimationFrame = callback => {
  videoFrames++;
  if (runFrames && videoFrames < 150) callback(videoFrames * 150);
};
document.createElement = (name, ...args) => name === 'canvas' ? createCanvas() : createElement(name, ...args);
document.hidden = false;
const visibility = new EventTarget();
document.addEventListener = visibility.addEventListener.bind(visibility);
document.removeEventListener = visibility.removeEventListener.bind(visibility);

const makeRepo = (id, name, counts, metadata = {}) => ({
  id, name, fullName: 'fixture/' + name,
  counts, total: counts.reduce((total, count) => total + count, 0), ...metadata,
});
const weeks = [
  { start: '2026-01-01', end: '2026-01-04', status: 'covered' },
  { start: '2026-01-05', end: '2026-01-11', status: 'partial' },
  { start: '2026-01-12', end: '2026-01-18', status: 'unknown' },
  { start: '2026-01-19', end: '2026-01-25', status: 'future' },
  { start: '2026-01-26', end: '2026-02-01', status: 'covered' },
  { start: '2026-02-02', end: '2026-02-08', status: 'covered' },
];
const dataset = {
  kind: 'public', username: 'fixture', year: 2026, coverage: { status: 'partial' }, weeks,
  repositories: [
    makeRepo('z', 'Café 工具', [8, 2, 0, 0, 5, 0], {
      stargazerCount: 11, forkCount: 0, activityDates: ['2026-01-07', '2026-01-06', '2025-12-31', '2026-01-07', '2026-02-30', 1, '2026-01-03'],
    }),
    makeRepo('a', 'Arc', [8, 3, 0, 0, 0, 6], {
      stargazerCount: 0, forkCount: 4, activityDates: ['2026-01-04', '2026-01-05', '2026-01-13'],
    }),
    makeRepo('q', 'Release 👩‍💻'.repeat(20), [0, 5, 0, 0, 2, 0], {
      stargazerCount: -1, forkCount: 0.1, activityDates: ['2026-01-01', '2026-01-15', '2026-02-07'],
    }),
    makeRepo('m', 'Tiny', [1, 0, 0, 0, 0, 0]),
  ],
};
const stats = { commits: '40', repos: '4', weeks: '4', profileContributions: '63' };
const settings = { scale: 'sqrt', layout: 'stacked', palette: 'nightfall', theme: 'dark', weeklyGuides: true, minCommits: 2, topN: 2 };
const outputs = {};
const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
svg.getScreenCTM = () => ({ inverse: () => ({}) });
const seen = [];
const chart = makeChart(svg, { onInspect: item => seen.push(item) });
chart.reveal(0);
svg.dispatchEvent(new Event('pointermove'));
const model = chart.update(dataset, settings);
assert.deepEqual(model.observed, [17, 10, 0, 0, 7, 6]);
assert.deepEqual(model.visible, [16, 8, 0, 0, 7, 6]);
assert.equal(model.total, 40);
assert.equal(model.visibleTotal, 37);
outputs.chart = {
  model,
  full: svg.toString(),
};
chart.reveal(1.5);
chart.highlight('z');
outputs.chart.reveal = svg.toString();
for (const key of ['Home', 'ArrowRight', 'End', 'ArrowLeft', 'Escape', 'Unknown']) {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
  svg.dispatchEvent(event);
}
const pointer = Object.assign(new Event('pointermove'), { clientX: 60, clientY: 40 });
svg.dispatchEvent(pointer);
svg.dispatchEvent(new Event('pointerleave'));
outputs.chart.inspections = seen;
outputs.chart.variants = [
  { ...settings, scale: 'log', theme: 'light', layout: 'centered', labels: false, smoothing: false, startWeek: 1, endWeek: 4, compact: true },
  { ...settings, scale: 'linear', palette: 'unknown', theme: 'unknown', startWeek: -4, endWeek: 100 },
  { ...settings, opacity: .31, minActiveWeeks: 2, minCommits: 90, startWeek: 2, endWeek: 0 },
  {},
].map(options => {
  const model = chart.update(dataset, options);
  return [model, svg.toString()];
});
const calendar = Array.from({ length: 53 }, (_, index) => {
  const formatDay = day => new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
  return { start: formatDay(1 + 7 * index), end: formatDay(7 + 7 * index), status: 'covered' };
});
const dense = { ...dataset, weeks: calendar, repositories: Array.from({ length: 24 }, (_, index) => {
  const counts = calendar.map((_, week) => week >= 13 && week <= 17 ? 50 + index : week === index ? 1 : 0);
  return makeRepo('dense-' + index, 'Project ' + index + 'long label '.repeat(index % 4), counts);
}) };
outputs.chart.dense = [];
for (const options of [{ palette: 'mono' }, { palette: 'aurora', compact: true }]) {
  const model = chart.update(dense, { ...options, topN: 24, minCommits: 1 });
  chart.reveal(13);
  outputs.chart.dense.push([model, svg.toString()]);
}
svg.dispatchEvent(Object.assign(new Event('pointerdown'), { clientX: 70, clientY: 0 }));
svg.dispatchEvent(Object.assign(new Event('pointermove'), { clientX: 70, clientY: 420 }));
chart.reveal(25);
svg.dispatchEvent(Object.assign(new Event('keydown'), { key: 'End' }));
chart.reveal(4);
svg.dispatchEvent(new Event('blur'));
outputs.chart.palette = palettes;

const root = document.createElement('section');
outputs.insights = [
  dataset, { ...dataset, repositories: [] }, { ...dataset, kind: 'mock' },
  { ...dataset, repositories: [
    makeRepo('1', 'Zulu', [5], { stargazerCount: 0, forkCount: 1, activityDates: ['2026-01-02', '2026-01-04'] }),
    makeRepo('2', 'Alpha', [5], { stargazerCount: 0, forkCount: 1, activityDates: ['2026-01-02', '2026-01-04'] }),
    makeRepo('3', 'Bravo', [5], { stargazerCount: -1, forkCount: 1.5, activityDates: ['2026-01-01', '2026-01-02', '2026-01-03'] }),
    ...['D', 'E', 'F', 'G'].map(name => makeRepo(name, name, [3])),
    makeRepo('8', 'Zero', [0], { stargazerCount: -1, forkCount: 0 }),
  ] },
  { ...dataset, repositories: [makeRepo('1', 'A', [1], { stargazerCount: 1, forkCount: 1, activityDates: ['2026-01-01'] })] },
  { ...dataset, repositories: [makeRepo('2', 'B', [2], { stargazerCount: 2, forkCount: 1, activityDates: ['2026-01-01', '2026-01-03'] })] },
].map(data => {
  renderInsights(root, data);
  return root.toString();
});

drawings.length = 0;
const longUsername = { ...dataset, username: 'Éclair 🧑🏽‍🚀'.repeat(50) };
const cases = [
  [longUsername, settings, { composition: 'video', stats, highlighted: 'z' }, 1.6],
  [dataset, { ...settings, scale: 'log' }, { composition: 'social', stats }, 2],
  [{ ...dataset, kind: 'mock' }, { scale: 'linear' }, { composition: 'chart', stats }, 1],
  [{ ...dataset, coverage: { status: 'complete' } }, { scale: 'sqrt' }, { composition: 'social', stats: { ...stats, profileContributions: undefined } }, 1.5],
];
outputs.export = [];
for (const args of cases) {
  const frame = prepareExportFrame(...args);
  await frame.draw(-1);
  await frame.draw(0);
  await frame.draw(0);
  await frame.draw(3);
  await frame.draw(100);
  outputs.export.push({ width: frame.canvas.width, height: frame.canvas.height });
}
assert.equal((await createPng(dataset, settings, { composition: 'social', stats, revealed: 2 })).type, 'image/png');
pngBlob = null;
await assert.rejects(createPng(dataset, settings, { composition: 'social', stats, revealed: 2 }), /could not encode/);
outputs.export.push(drawings.splice(0), imageDecodes);

outputs.video = [];
for (const [mode, speed, range] of [['mp4', 1, {}], ['webm', 2, { startWeek: 1, endWeek: 2 }]]) {
  videoMode = mode;
  fallbackType = mode === 'webm';
  videoFrames = 0;
  const { blob, extension } = await createTimelineVideo(dataset, { ...settings, ...range }, { stats, speed, highlighted: 'a' });
  assert.equal(extension, mode);
  assert.equal(blob.type, 'video/' + mode);
  assert.equal(await blob.text(), 'output');
  outputs.video.push({ frames: videoFrames, count: stopCount, drawings: drawings.splice(0) });
}
videoMode = 'unsupported';
await assert.rejects(createTimelineVideo(dataset, settings, { stats }), /supports MP4 or WebM/);
videoMode = 'mp4';
recordingError = new Error('device failure');
await assert.rejects(createTimelineVideo(dataset, settings, { stats }), /device failure/);
recordingError.name = 'NotSupportedError';
await assert.rejects(createTimelineVideo(dataset, settings, { stats }), /supports MP4 or WebM/);
document.hidden = true;
await assert.rejects(createTimelineVideo(dataset, settings, { stats }), /tab visible/);
document.hidden = false;
const controller = new AbortController();
controller.abort(new Error('aborted by test'));
await assert.rejects(createTimelineVideo(dataset, settings, { stats, signal: controller.signal }), /aborted by test/);

recordingError = undefined;
const videoState = { stats };
async function rejectRecording(configure, error, state = videoState) {
  videoFrames = 0;
  configure();
  try {
    await assert.rejects(createTimelineVideo(dataset, settings, state), error);
  } finally {
    onStart = undefined;
    globalThis.MediaRecorder = Recorder;
    Object.defineProperty(document, 'hidden', { value: false, configurable: true, writable: true });
    runFrames = true;
  }
}
await rejectRecording(() => { globalThis.MediaRecorder = undefined; }, /recording video from a canvas/);
await rejectRecording(() => {
  let reads = 0;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => ++reads === 2 });
}, /tab visible/);
await rejectRecording(() => {
  runFrames = false;
  onStart = recorder => queueMicrotask(() => recorder.stop());
}, /stopped recording before the video was complete/);
await rejectRecording(() => {
  runFrames = false;
  onStart = recorder => queueMicrotask(() => {
    recorder.dispatchEvent(Object.assign(new globalThis.Event('error'), { error: new Error('device error') }));
  });
}, /device error/);
await rejectRecording(() => {
  runFrames = false;
  onStart = recorder => queueMicrotask(() => recorder.dispatchEvent(new globalThis.Event('error')));
}, /Video recording failed/);
await rejectRecording(() => {
  runFrames = false;
  onStart = () => queueMicrotask(() => {
    document.hidden = true;
    visibility.dispatchEvent(new globalThis.Event('visibilitychange'));
  });
}, /tab visible/);
const during = new AbortController();
await rejectRecording(() => {
  runFrames = false;
  onStart = () => queueMicrotask(() => during.abort(new Error('aborted while recording')));
}, /aborted while recording/, { ...videoState, signal: during.signal });
emitChunks = false;
await rejectRecording(() => {}, /produced an empty video/);

const fingerprints = Object.fromEntries(Object.entries(outputs).map(([name, value]) => [
  name, createHash('sha256').update(JSON.stringify(value)).digest('hex'),
]));
if (process.env.WRAPPED_RECORD_FIXTURES) {
  console.log(JSON.stringify(fingerprints, null, 2));
} else {
  const expected = JSON.parse(await readFile(new URL('./render-contracts.json', import.meta.url), 'utf8'));
  assert.deepEqual(fingerprints, expected);
}
