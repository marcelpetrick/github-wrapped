// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

const packagePath = process.env.WRAPPED_PLAYWRIGHT_MODULE;
const { chromium } = await import(packagePath ? pathToFileURL(packagePath).href : 'playwright-core');
const root = new URL('../', import.meta.url);

test('chart and export remain usable in uncommon browser states', { timeout: 15_000 }, async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.route('http://wrapped.test/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') {
        await route.fulfill({ contentType: 'text/html', body: '<!doctype html><body></body>' });
      } else if (/^\/web\/[a-z-]+\.js$/.test(path)) {
        const body = await readFile(new URL(path.slice(1), root), 'utf8');
        await route.fulfill({ contentType: 'text/javascript', body });
      } else {
        await route.fulfill({ status: 404 });
      }
    });
    await page.coverage.startJSCoverage();
    await page.goto('http://wrapped.test/');
    const result = await page.evaluate(async () => {
      const { makeChart } = await import('/web/chart.js');
      const { prepareExportFrame } = await import('/web/export.js');
      const { createTimelineVideo } = await import('/web/video.js');
      const dataset = {
        username: 'fixture', kind: 'public', year: 2026,
        coverage: { status: 'complete' },
        weeks: [
          { start: '2026-01-01', end: '2026-01-04', status: 'covered' },
          { start: '2026-01-05', end: '2026-01-11', status: 'unknown' },
        ],
        repositories: [{ id: 'tool', name: 'Café 工具', fullName: 'fixture/tool', total: 12, counts: [12, 0] }],
      };
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '800');
      svg.setAttribute('height', '300');
      document.body.append(svg);
      const inspections = [];
      const chart = makeChart(svg, { onInspect: item => inspections.push(item?.index ?? null) });
      svg.dispatchEvent(new PointerEvent('pointermove'));
      svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
      chart.reveal(0);

      // Browsers can deny the text-measurement canvas while SVG is still usable.
      const nativeContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = () => null;
      const fallbackChart = makeChart(svg, { onInspect: item => inspections.push(item?.index ?? null) });
      HTMLCanvasElement.prototype.getContext = nativeContext;
      fallbackChart.update(dataset, { palette: 'unknown', theme: 'unknown', scale: 'log' });
      const fallbackLabel = svg.querySelector('[data-repository-label]')?.textContent;
      const unknownWasShaded = Boolean(svg.querySelector('rect[opacity=".27"], rect[opacity="0.27"]'));
      svg.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
      fallbackChart.reveal(0);
      fallbackChart.update(dataset, { labels: false });
      fallbackChart.reveal(1);
      const labelsAreOff = !svg.querySelector('[data-repository-label]');

      document.body.style.cssText = '--bg:#112233;--text:#fff;--muted:#99aabb;--accent:#ddeeff';
      const strings = [];
      const nativeFillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...args) {
        strings.push(text);
        return nativeFillText.call(this, text, ...args);
      };
      const stats = { commits: '12', repos: '1', weeks: '1' };
      const frame = prepareExportFrame(dataset, { scale: 'linear' }, { composition: 'social', stats }, 1);
      CanvasRenderingContext2D.prototype.fillText = nativeFillText;
      await frame.draw(2);
      const background = [...frame.canvas.getContext('2d').getImageData(0, 0, 1, 1).data];
      const nativeRecorder = window.MediaRecorder;
      const nativeFrame = window.requestAnimationFrame;
      let tick = performance.now();
      window.requestAnimationFrame = callback => setTimeout(() => callback(tick += 55), 0);
      window.MediaRecorder = class RecorderWithoutBlobType extends EventTarget {
        static isTypeSupported = mime => mime.startsWith('video/webm');
        state = 'inactive';
        mimeType = 'video/webm;codecs=vp9';
        start() { this.state = 'recording'; }
        stop() {
          this.state = 'inactive';
          this.dispatchEvent(new MessageEvent('dataavailable', { data: new Blob(['recording']) }));
          this.dispatchEvent(new Event('stop'));
        }
      };
      let video;
      try {
        video = await createTimelineVideo(dataset, { scale: 'linear' }, { stats, speed: 2 });
      } finally {
        window.MediaRecorder = nativeRecorder;
        window.requestAnimationFrame = nativeFrame;
      }
      return { fallbackLabel, unknownWasShaded, inspections, labelsAreOff, strings, background, extension: video.extension, mime: video.blob.type };
    });

    assert.equal(result.fallbackLabel, 'Café 工具');
    assert.equal(result.unknownWasShaded, true);
    assert.ok(result.inspections.includes(0));
    assert.equal(result.inspections.at(-1), null);
    assert.equal(result.labelsAreOff, true);
    assert.ok(result.strings.includes('Public snapshot · Linear scale'));
    assert.deepEqual(result.background, [17, 34, 51, 255]);
    assert.equal(result.extension, 'webm');
    assert.equal(result.mime, 'video/webm');
    const entries = await page.coverage.stopJSCoverage();
    if (process.env.WRAPPED_UI_COVERAGE) await writeFile(process.env.WRAPPED_UI_COVERAGE, JSON.stringify(entries));
  } finally {
    await browser.close();
  }
});
