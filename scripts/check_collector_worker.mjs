// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';

test('worker translates messages into progress, results, and public errors', async ({ mock }) => {
  const events = [];
  let receive;
  const workerScope = {
    addEventListener(type, handler) {
      assert.equal(type, 'message');
      receive = handler;
    },
    postMessage(event) {
      events.push(event);
    },
  };
  Object.defineProperty(globalThis, 'self', { configurable: true, value: workerScope });
  try {
    let calls = 0;
    mock.method(globalThis, 'fetch', async ({ pathname }) => {
      calls++;
      if (pathname === '/users/fixture-user') return Response.json({ login: 'fixture-user', id: 42 });
      if (pathname === '/users/fixture-user/repos') return Response.json([]);
      assert.equal(pathname, '/search/commits');
      return Response.json({ items: [], total_count: 0 });
    });
    await import('../web/collect-worker.js');
    assert.equal(typeof receive, 'function');
    const year = new Date().getUTCFullYear();
    await receive({ data: { username: 'fixture-user', year } });
    assert.equal(calls, 3);
    assert.deepEqual(events.map(event => event.type), ['progress', 'progress', 'progress', 'result']);
    assert.deepEqual(events.slice(0, 3).map(({ progress }) => [
      progress.requests, progress.requestBudget, progress.bucket,
    ]), [[1, 52, 'core'], [2, 52, 'core'], [3, 52, 'search']]);
    assert.equal(events.at(-1).dataset.username, 'fixture-user');
    assert.equal(events.at(-1).dataset.coverage.observedCommitCount, 0);

    await receive({ data: { username: 'bad/handle', year } });
    assert.equal(calls, 3);
    assert.deepEqual(events.at(-1), {
      type: 'error', message: 'Enter a valid GitHub username.', code: 'invalid-username', resetAt: null,
    });

    workerScope.postMessage = event => {
      if (event.type === 'progress') throw new Error('Unexpected progress delivery failure');
      events.push(event);
    };
    await receive({ data: { username: 'fixture-user', year } });
    assert.deepEqual(events.at(-1), {
      type: 'error', message: 'GitHub collection could not finish. Try again later.', code: 'unavailable', resetAt: null,
    });
  } finally {
    delete globalThis.self;
  }
});
