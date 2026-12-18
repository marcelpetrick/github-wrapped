// SPDX-License-Identifier: GPL-3.0-or-later

import { collectGitHub } from './collect.js';

self.addEventListener('message', async ({ data: { username, year } }) => {
  try {
    const dataset = await collectGitHub(username, year, {
      onProgress: progress => self.postMessage({ type: 'progress', progress }),
    });
    self.postMessage({ type: 'result', dataset });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error.code ? error.message : 'GitHub collection could not finish. Try again later.',
      code: error.code ?? 'unavailable',
      resetAt: error.resetAt ?? null,
    });
  }
});
