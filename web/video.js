// SPDX-License-Identifier: GPL-3.0-or-later
import { prepareExportFrame } from './export.js';

const formats = [
  'video/mp4;codecs=avc1.420028',
  'video/mp4;codecs=avc1',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm;codecs=vp8',
];
const frameRate = 30;

function startRecorder(stream) {
  for (const mimeType of formats) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue;
    try {
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
      recorder.start();
      return recorder;
    } catch (error) {
      if (error.name !== 'NotSupportedError') throw error;
    }
  }
  throw new Error('Try a browser that supports MP4 or WebM video recording.');
}

export async function createTimelineVideo(dataset, settings, {
  stats, highlighted, speed = 1, signal,
}) {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('Try a browser that supports recording video from a canvas.');
  }
  signal?.throwIfAborted();
  const frame = prepareExportFrame(dataset, settings, { composition: 'video', stats, highlighted }, 1.6);
  const { canvas, startWeek, endWeek } = frame;
  const weekCount = endWeek - startWeek + 1;
  const animationDuration = Math.max(2200, 9500 * weekCount / (dataset.weeks.length * speed));
  const introduction = 350;
  const duration = introduction + animationDuration + 1400;
  const hiddenError = () => new Error('Keep this tab visible while recording the video, then try again.');
  if (document.hidden) throw hiddenError();
  await frame.draw(startWeek);
  signal?.throwIfAborted();
  if (document.hidden) throw hiddenError();

  const stream = canvas.captureStream(frameRate);
  let recorder;
  let abort;
  let visibilityChange;
  let timeout;
  let finished = false;
  try {
    recorder = startRecorder(stream);
    const recorded = new Promise((resolve, reject) => {
      const chunks = [];
      abort = () => reject(signal.reason);
      signal?.addEventListener('abort', abort, { once: true });
      visibilityChange = () => {
        if (document.hidden) reject(hiddenError());
      };
      document.addEventListener('visibilitychange', visibilityChange);
      timeout = setTimeout(() => reject(new Error('The browser did not finish recording. Try again.')), duration + 5_000);
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) chunks.push(event.data);
      });
      recorder.addEventListener('error', event => reject(event.error ?? new Error('Video recording failed.')), { once: true });
      recorder.addEventListener('stop', () => {
        if (!finished) {
          reject(new Error('The browser stopped recording before the video was complete. Try again.'));
          return;
        }
        if (!chunks.length) {
          reject(new Error('The browser produced an empty video.'));
          return;
        }
        const type = (chunks[0].type || recorder.mimeType).split(';')[0];
        resolve({ blob: new Blob(chunks, { type }), extension: type === 'video/mp4' ? 'mp4' : 'webm' });
      }, { once: true });
    });

    async function recordFrames() {
      const started = performance.now();
      let elapsed = 0;
      let previousFrame = -Infinity;
      while (elapsed < duration) {
        const timestamp = await new Promise(resolve => requestAnimationFrame(resolve));
        signal?.throwIfAborted();
        if (recorder.state === 'inactive') return;
        if (timestamp - previousFrame < 1000 / frameRate - 1) continue;
        previousFrame = timestamp;
        elapsed = timestamp - started;
        const progress = Math.max(0, Math.min(1, (elapsed - introduction) / animationDuration));
        await frame.draw(startWeek + weekCount * progress);
      }
      if (recorder.state !== 'inactive') {
        finished = true;
        recorder.stop();
      }
    }

    await Promise.race([recordFrames(), recorded]);
    return await recorded;
  } finally {
    signal?.removeEventListener('abort', abort);
    if (visibilityChange) document.removeEventListener('visibilitychange', visibilityChange);
    clearTimeout(timeout);
    try {
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    } finally {
      for (const track of stream.getTracks()) track.stop();
    }
  }
}
