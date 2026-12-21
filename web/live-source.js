// SPDX-License-Identifier: GPL-3.0-or-later
import { collectionPolicy } from './collect.js';

const storageKey = 'github-wrapped:1:' + collectionPolicy;
const freshness = 24 * 60 * 60 * 1000;
const maxEntries = 5;

function readCache() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
}

function writeCache(cache) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(cache));
  } catch {
    // Collection and export are still available when browser storage is full or disabled.
  }
}

function saveResult(key, dataset) {
  const cache = readCache();
  delete cache[key];
  cache[key] = { timestamp: Date.now(), dataset };
  const entries = Object.entries(cache).slice(-maxEntries);
  writeCache(Object.fromEntries(entries));
}

function resetMessage(resetAt) {
  if (!resetAt) return '';
  const time = new Date(resetAt);
  return time.getTime() > Date.now() ? ' GitHub’s rate limit resets around ' + time.toLocaleTimeString() + '.' : '';
}

export function bindLiveSource({ year, validateDataset, onStart, onDataset, onBundled }) {
  const form = document.getElementById('wrapped-form');
  const input = document.getElementById('github-username');
  const progress = document.getElementById('live-progress');
  const budget = document.getElementById('live-budget');
  const cancelButton = document.getElementById('live-cancel');
  const refresh = document.getElementById('live-refresh');
  const clear = document.getElementById('live-clear');
  const bundledHandle = input.defaultValue.toLowerCase();
  let active;
  let latest;

  function username() {
    return input.value.trim().replace(/^@/, '').toLowerCase();
  }

  function cacheKey(handle) {
    return year + ':' + handle;
  }

  function syncControls() {
    cancelButton.hidden = !active;
    const cached = Boolean(readCache()[cacheKey(username())]);
    const bundled = username() === bundledHandle;
    refresh.hidden = bundled || Boolean(active) || (!cached && latest !== username());
    clear.hidden = bundled || Boolean(active) || !cached;
  }

  function cancel(message = '') {
    active?.worker.terminate();
    active = undefined;
    progress.textContent = message;
    if (!message) budget.textContent = '';
    syncControls();
  }

  function display(value, fromCache) {
    const dataset = validateDataset(value);
    const handle = dataset.username.toLowerCase();
    latest = handle;
    if (username() === handle) input.value = dataset.username;
    onDataset(dataset);
    let status = fromCache ? 'Showing the saved result for @' : 'Showing browser results for @';
    status += dataset.username + '.';
    if (dataset.coverage.status !== 'complete') status += ' Coverage is partial.';
    status += resetMessage(dataset.coverage.rateLimit?.resetAt);
    progress.textContent = status;
    if (fromCache) budget.textContent = '0 API calls · Used the saved result';
    else budget.textContent = dataset.coverage.requestsMade + ' API calls used';
    syncControls();
    return dataset;
  }

  function start(force) {
    const handle = username();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?$/.test(handle) || handle.includes('--')) {
      progress.textContent = 'Enter a GitHub username using up to 39 letters, numbers, or hyphens.';
      input.focus();
      return;
    }
    if (!force && active?.handle === handle) return;
    cancel();
    if (handle === bundledHandle) {
      onBundled();
      budget.textContent = '0 API calls · Used the bundled snapshot';
      return;
    }
    onStart();
    const key = cacheKey(handle);
    const saved = readCache()[key];
    if (!force && saved?.timestamp > Date.now() - freshness) {
      try {
        display(saved.dataset, true);
        return;
      } catch {
        // A stale or invalid entry must not prevent a fresh collection.
      }
    }

    let worker;
    try {
      worker = new Worker(new URL('./collect-worker.js', import.meta.url), { type: 'module' });
    } catch {
      progress.textContent = 'This browser could not start collection. Try again or import saved JSON.';
      return;
    }
    active = { worker, handle };
    progress.textContent = 'Checking GitHub for @' + handle + '…';
    syncControls();

    worker.addEventListener('message', ({ data }) => {
      if (active?.worker !== worker) return;
      if (data.type === 'progress') {
        const { message, requests, requestBudget, remaining, bucket } = data.progress;
        progress.textContent = message;
        budget.textContent = requests + ' API calls started · ' + (requestBudget - requests) + ' scan requests left';
        if (Number.isInteger(remaining)) {
          budget.textContent += ' · GitHub reported ' + remaining + ' ' + bucket + ' requests left';
        }
        return;
      }
      const lastBudget = budget.textContent;
      cancel();
      if (data.type === 'error') {
        progress.textContent = data.message + resetMessage(data.resetAt);
        budget.textContent = lastBudget;
        return;
      }
      if (data.type === 'result') {
        try {
          const result = display(data.dataset, false);
          saveResult(key, result);
          syncControls();
        } catch {
          progress.textContent = 'GitHub returned data that could not be displayed. Try again or import saved JSON.';
        }
      }
    });
    worker.addEventListener('error', () => {
      if (active?.worker === worker) cancel('Browser collection could not start. Reload the page and try again.');
    });
    worker.postMessage({ username: handle, year });
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    start(false);
  });
  input.addEventListener('input', syncControls);
  refresh.addEventListener('click', () => start(true));
  cancelButton.addEventListener('click', () => cancel('Collection cancelled.'));
  clear.addEventListener('click', () => {
    const cache = readCache();
    delete cache[cacheKey(username())];
    writeCache(cache);
    progress.textContent = 'Removed the saved browser result for @' + username() + '.';
    syncControls();
  });
  syncControls();
  return { cancel };
}
