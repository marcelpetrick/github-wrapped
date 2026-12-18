// SPDX-License-Identifier: GPL-3.0-or-later
import assert from 'node:assert/strict';
import test from 'node:test';

import { collectGitHub } from '../web/collect.js';

const login = 'fixture-user';
const year = 2026;
const now = new Date('2026-02-10T12:00:00Z');
const repository = { id: 11, name: 'week-tool', full_name: 'fixture-user/week-tool' };

function commit(character, date, author = { id: 42, login }) {
  return {
    sha: character.repeat(40),
    author,
    commit: { author: { date }, message: 'Fixture commit' },
    repository,
  };
}

function mockGitHub(search, owned = []) {
  const calls = [];
  const fetcher = async address => {
    const url = new URL(address.url ?? address);
    assert.equal(url.origin, 'https://api.github.com');
    calls.push(url);
    if (url.pathname === '/users/' + login) {
      return Response.json({ login, id: 42 });
    }
    if (url.pathname === '/users/' + login + '/repos') {
      return Response.json(owned);
    }
    if (/^\/repos\/fixture-user\/repo-\d+\/commits$/.test(url.pathname)) return Response.json([]);
    assert.equal(url.pathname, '/search/commits');
    assert.match(url.searchParams.get('q'), /\bauthor:fixture-user\b/);
    return search(url);
  };
  return { calls, fetcher };
}

function page(items, totalCount, headers) {
  return Response.json({ items, total_count: totalCount, incomplete_results: false }, { headers });
}

function nextPage(url) {
  const next = new URL(url);
  next.searchParams.set('page', '2');
  return { Link: '<' + next + '>; rel="next"' };
}

test('collects paginated commits once and normalizes dates to the UTC chart calendar', async () => {
  const first = commit('a', '2026-01-05T00:30:00+02:00');
  const second = commit('b', '2026-02-01T22:30:00-03:00');
  const future = commit('c', '2026-03-01T10:00:00Z');
  const unrelated = commit('d', '2026-01-10T10:00:00Z', { id: 43, login: 'other-user' });
  const { calls, fetcher } = mockGitHub(url => url.searchParams.get('page') === '2'
    ? page([first, second, future, unrelated], 5)
    : page([first], 5, nextPage(url)));
  const result = await collectGitHub(login, year, { fetcher, now });

  assert.equal(calls.filter(url => url.pathname === '/search/commits').length, 2);
  assert.equal(result.schemaVersion, 1);
  assert.equal(result.username, login);
  assert.equal(result.kind, 'public');
  assert.equal(result.weeks.length, 53);
  assert.equal(result.weeks[0].start, '2026-01-01');
  assert.equal(result.weeks[0].end, '2026-01-04');
  assert.equal(result.weeks.at(-1).end, '2026-12-31');
  assert.equal(result.weeks.at(-1).status, 'future');

  assert.equal(result.repositories.length, 1);
  const repo = result.repositories[0];
  assert.equal(repo.fullName, repository.full_name);
  assert.equal(repo.total, 2);
  assert.equal(repo.counts.length, result.weeks.length);
  assert.equal(repo.counts[0], 1);
  assert.equal(repo.counts[5], 1);
  assert.equal(repo.counts.at(-1), null);
  assert.deepEqual(repo.activityDates, ['2026-01-04', '2026-02-02']);
  assert.equal(result.coverage.status, 'partial');
});

test('stops pagination when GitHub rate-limits a partial collection', async () => {
  let searchCalls = 0;
  const first = commit('a', '2026-01-05T16:00:00Z');
  const { fetcher } = mockGitHub(url => {
    searchCalls++;
    if (searchCalls === 1) return page([first], 4, nextPage(url));
    return Response.json({ message: 'API rate limit exceeded' }, {
      status: 403,
      headers: { 'X-RateLimit-Remaining': '0', 'Retry-After': '60' },
    });
  });
  const result = await collectGitHub(login, year, { fetcher, now });

  assert.equal(searchCalls, 2);
  assert.equal(result.repositories[0].total, 1);
  assert.equal(result.coverage.status, 'partial');
  assert.equal(result.coverage.rateLimit.remaining, 0);
  assert.equal(result.coverage.rateLimit.resetAt, '2026-02-10T12:01:00.000Z');
  assert.match(result.coverage.notices.join(' '), /request limit/i);
});

test('splits a capped search into consecutive date windows', async () => {
  const windows = [];
  const { fetcher } = mockGitHub(url => {
    const match = url.searchParams.get('q').match(/author-date:(\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})/);
    assert.ok(match);
    windows.push(match.slice(1));
    return page([], windows.length === 1 ? 1001 : 0);
  });
  await collectGitHub(login, year, { fetcher, now });

  assert.equal(windows.length, 3);
  const [whole, ...parts] = windows;
  const [early, late] = parts.sort(([a], [b]) => a.localeCompare(b));
  assert.equal(early[0], whole[0]);
  assert.equal(late[1], whole[1]);
  assert.equal(Date.parse(late[0]) - Date.parse(early[1]), 86_400_000);
});

test('bounds owned history requests even for a larger repository catalog', async () => {
  const owned = Array.from({ length: 32 }, (_, id) => ({
    id: id + 1,
    name: 'repo-' + id,
    full_name: login + '/repo-' + id,
  }));
  const { calls, fetcher } = mockGitHub(() => page([], 0), owned);
  const result = await collectGitHub(login, year, { fetcher, now });

  assert.equal(calls.filter(url => url.pathname.startsWith('/repos/')).length, 16);
  assert.equal(result.coverage.ownedRepositoriesListed, 32);
  assert.match(result.coverage.notices.join(' '), /history reached its browser request budget/i);
});

test('cancellation stops the active request and skips discovery', async () => {
  const controller = new AbortController();
  const requests = [];
  const fetcher = (url, { signal }) => {
    requests.push(url.pathname);
    return new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    });
  };
  const collecting = collectGitHub(login, year, { fetcher, now, signal: controller.signal });
  controller.abort();

  await assert.rejects(collecting, { name: 'AbortError' });
  assert.deepEqual(requests, ['/users/' + login]);
});

test('rejects invalid handles and stops after GitHub reports an unknown user', async () => {
  const requests = [];
  const fetcher = async url => {
    requests.push(url.pathname);
    return Response.json({ message: 'Not Found' }, { status: 404 });
  };
  await assert.rejects(collectGitHub('invalid/handle', year, { fetcher, now }), { code: 'invalid-username' });
  assert.deepEqual(requests, []);
  await assert.rejects(collectGitHub(login, year, { fetcher, now }), { code: 'not-found' });
  assert.deepEqual(requests, ['/users/' + login]);
});
