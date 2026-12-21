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
  for (const handle of ['invalid/handle', undefined]) {
    await assert.rejects(collectGitHub(handle, year, { fetcher, now }), { code: 'invalid-username' });
  }
  assert.deepEqual(requests, []);
  await assert.rejects(collectGitHub(login, year, { fetcher, now }), { code: 'not-found' });
  assert.deepEqual(requests, ['/users/' + login]);
});

test('attributes owned history commits, preferring the non-fork over duplicate search results', async () => {
  const branchDate = '2026-01-05T05:30:00Z';
  const upstream = { ...repository, id: 21, fork: false, language: 'C' };
  const duplicate = { ...commit('a', branchDate), repository: { ...repository, id: 22, fork: true, full_name: 'other-user/fork' } };
  const merge = { ...commit('b', branchDate, null), parents: [{}, {}], committer: { login: 'Fixture-User' } };
  const coauthored = commit('c', branchDate, null);
  coauthored.commit.message += '\n\nCo-authored-by: Unrelated <example@invalid.test>\nCo-authored-by: Fixture <42+fixture-user@users.noreply.github.com>';
  const fetcher = async address => {
    const url = new URL(address);
    if (url.pathname === '/users/' + login) return Response.json({ login, id: 42 });
    if (url.pathname === '/users/' + login + '/repos') {
      return url.searchParams.get('page') === '1'
        ? Response.json([upstream], { headers: nextPage(url) })
        : Response.json([null]);
    }
    if (url.pathname === '/search/commits') return page([duplicate], 1);
    assert.equal(url.pathname, '/repos/' + repository.full_name + '/commits');
    return url.searchParams.get('page') === '1'
      ? Response.json([commit('a', branchDate), merge], { headers: nextPage(url) })
      : Response.json([coauthored]);
  };
  const result = await collectGitHub(login, year, { fetcher, now });
  assert.equal(result.coverage.histories[repository.full_name].status, 'complete');
  assert.deepEqual(result.coverage.attributionCounts, { author: 1, 'merge-committer': 1, 'co-author': 1 });
  assert.deepEqual(result.repositories.map(({ id, total, language }) => ({ id, total, language })), [
    { id: upstream.id, total: 3, language: 'C' },
  ]);
  assert.doesNotMatch(JSON.stringify(result), /users\.noreply\.github\.com|Unrelated/);
});

test('allows an inaccessible or empty repository and reports an incomplete search', async () => {
  const inaccessible = { ...repository, id: 44, name: 'gone', full_name: login + '/gone' };
  const fetcher = async ({ pathname }) => {
    if (pathname === '/users/' + login) return Response.json({ login });
    if (pathname === '/users/' + login + '/repos') return Response.json([inaccessible, repository]);
    if (pathname === '/search/commits') {
      return Response.json({ items: [commit('a', '2026-01-05T05:30:00Z', null)], total_count: 1, incomplete_results: true });
    }
    if (pathname === '/repos/' + inaccessible.full_name + '/commits') return new Response(null, { status: 404 });
    assert.equal(pathname, '/repos/' + repository.full_name + '/commits');
    return new Response(null, { status: 409 });
  };
  const result = await collectGitHub(login, year, { fetcher, now });
  assert.equal(result.coverage.search.status, 'partial');
  assert.equal(result.coverage.histories[inaccessible.full_name].status, 'partial');
  assert.equal(result.coverage.histories[repository.full_name].status, 'empty');
  assert.match(result.coverage.summary, /incomplete commit search results/);
  assert.match(result.coverage.summary, /no longer accessible/);
  assert.deepEqual(result.repositories, []);
});

test('rejects invalid years, organization accounts, server and network failures, and malformed JSON', async () => {
  const unavailable = { code: 'unavailable' };
  const neverFetch = () => assert.fail('Unexpected GitHub request');
  await assert.rejects(collectGitHub(login, 2030, { fetcher: neverFetch, now }), { code: 'invalid-year' });
  for (const [fetcher, expected] of [
    [async () => Response.json({ login, type: 'Organization' }), { code: 'not-found' }],
    [async () => new Response(null, { status: 503 }), { ...unavailable, message: /HTTP 503/ }],
    [async () => { throw new TypeError('Network unavailable'); }, { ...unavailable, message: /could not be reached/ }],
    [async () => new Response('<html>'), { ...unavailable, message: /unreadable response/ }],
  ]) {
    await assert.rejects(collectGitHub(login, year, { fetcher, now }), expected);
  }
});

test('rejects a rate limit before any activity and does not retry the exhausted category', async () => {
  const reset = Date.parse('2026-02-10T12:15:00Z') / 1000;
  let ownedRequests = 0;
  const fetcher = async url => {
    if (url.pathname === '/users/' + login) return Response.json({ login, id: 42 });
    if (url.pathname === '/users/' + login + '/repos') {
      ownedRequests++;
      return Response.json([repository], { headers: { ...nextPage(url), 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': String(reset) } });
    }
    assert.equal(url.pathname, '/search/commits');
    return Response.json({ message: 'Too many requests' }, { status: 429 });
  };
  await assert.rejects(collectGitHub(login, year, { fetcher, now }), {
    code: 'rate-limited', resetAt: '2026-02-10T12:15:00.000Z',
  });
  assert.equal(ownedRequests, 1);
});

test('stops at the total browser request budget even when GitHub keeps advertising pages', async () => {
  const calls = [];
  const fetcher = async url => {
    calls.push(url.pathname);
    if (url.pathname === '/users/' + login) return Response.json({ login, id: 42 });
    assert.equal(url.pathname, '/users/' + login + '/repos');
    return Response.json([], { headers: nextPage(url) });
  };
  await assert.rejects(collectGitHub(login, year, { fetcher, now }), {
    code: 'unavailable', message: /did not return usable public activity/,
  });
  assert.equal(calls.length, 52);
});

test('ignores malformed commit entries and sorts repositories with equal totals', async () => {
  const valid = commit('a', '2026-01-05T05:30:00Z');
  const second = { ...valid, sha: 'b'.repeat(40), repository: { id: 12, name: 'another', full_name: login + '/another' } };
  const withoutMessage = { ...valid, sha: 'c'.repeat(40), author: null, commit: { author: valid.commit.author } };
  const withoutDate = { ...valid, sha: 'd'.repeat(40), commit: { message: 'Date missing' } };
  const entries = [valid, second, withoutMessage, withoutDate, { ...valid, sha: '' }, { ...valid, repository: null }];
  const { fetcher } = mockGitHub(() => page(entries, entries.length));
  const result = await collectGitHub(login, year, { fetcher, now });
  assert.deepEqual(result.repositories.map(({ name, total }) => [name, total]), [['another', 1], ['week-tool', 1]]);
});

test('preserves usable activity when one API endpoint returns the wrong shape', async () => {
  const valid = commit('a', '2026-01-05T05:30:00Z');
  for (const [invalidPath, expected, searchBody, historyBody] of [
    ['/users/' + login + '/repos', /unreadable repository list/, { items: [valid] }, []],
    ['/search/commits', /unreadable commit search/, [], [valid]],
    ['/repos/' + repository.full_name + '/commits', /unreadable commit history/, { items: [valid] }, {}],
  ]) {
    const fetcher = async ({ pathname }) => {
      if (pathname === '/users/' + login) return Response.json({ login, id: 42 });
      if (pathname === '/users/' + login + '/repos') return Response.json(pathname === invalidPath ? {} : [repository]);
      if (pathname === '/search/commits') return Response.json(searchBody);
      return Response.json(historyBody);
    };
    const result = await collectGitHub(login, year, { fetcher, now });
    assert.equal(result.coverage.observedCommitCount, 1);
    assert.match(result.coverage.summary, expected);
  }
  const { fetcher } = mockGitHub(() => Response.json({ message: 'Archive unavailable' }, { status: 503 }));
  await assert.rejects(collectGitHub(login, year, { fetcher, now }), { code: 'unavailable', message: /HTTP 503/ });
});

test('honors the search-page budget and reports that further search results were skipped', async () => {
  const { calls, fetcher } = mockGitHub(url => page([], 1000, nextPage(url)));
  // A capped query window can consume the allowance before a second window begins.
  const cappedFetcher = async url => {
    if (url.pathname === '/search/commits' && !calls.some(call => call.pathname === '/search/commits')) {
      calls.push(url);
      return page([], 2000);
    }
    return fetcher(url);
  };
  const result = await collectGitHub(login, year, { fetcher: cappedFetcher, now });
  assert.equal(result.coverage.search.requests, 10);
  assert.match(result.coverage.summary, /search reached its browser request budget/i);
});

test('distinguishes secondary rate limits from generic forbidden responses', async () => {
  for (const [response, code] of [
    [new Response('<html>', { status: 403 }), 'unavailable'],
    [Response.json({ message: 'Secondary rate limit' }, { status: 403 }), 'rate-limited'],
    [new Response(null, { status: 403, headers: { 'Retry-After': '60' } }), 'rate-limited'],
  ]) {
    await assert.rejects(collectGitHub(login, year, { fetcher: async () => response, now }), { code });
  }
});

test('propagates cancellation and unexpected callback failures during discovery', async () => {
  const controller = new AbortController();
  const calls = [];
  const fetcher = async (url, { signal }) => {
    calls.push(url.pathname);
    if (url.pathname === '/users/' + login) return Response.json({ login, id: 42 });
    controller.abort();
    signal.throwIfAborted();
  };
  await assert.rejects(collectGitHub(login, year, { fetcher, now, signal: controller.signal }), { name: 'AbortError' });
  assert.deepEqual(calls, ['/users/' + login, '/users/' + login + '/repos']);

  const failure = new Error('Progress callback failed');
  const mock = mockGitHub(() => page([], 0));
  const onProgress = ({ message }) => {
    if (message.includes('repositories')) throw failure;
  };
  await assert.rejects(collectGitHub(login, year, { fetcher: mock.fetcher, now, onProgress }), failure);
  assert.equal(mock.calls.length, 1);
});

test('uses the public API anonymously and preserves exact historical calendar coverage', async () => {
  const calls = [];
  const progress = [];
  const fetcher = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.deepEqual(options.headers, { Accept: 'application/vnd.github+json' });
    assert.ok(options.signal instanceof AbortSignal);
    calls.push([url.pathname, Object.fromEntries(url.searchParams)]);
    if (url.pathname === '/users/7') return Response.json({ login: '7', id: 7 }, {
      headers: { 'X-RateLimit-Remaining': '41', 'X-RateLimit-Reset': '1770728400' },
    });
    if (url.pathname === '/users/7/repos') {
      return Response.json([], { headers: { 'X-RateLimit-Remaining': ' ', 'X-RateLimit-Reset': 'bad' } });
    }
    assert.equal(url.pathname, '/search/commits');
    return page([], 0);
  };
  const result = await collectGitHub(' @7 ', 2008, { fetcher, now, onProgress: item => progress.push(item) });
  assert.deepEqual(calls, [
    ['/users/7', {}],
    ['/users/7/repos', { type: 'owner', sort: 'pushed', per_page: '100', page: '1' }],
    ['/search/commits', { q: 'author:7 author-date:2008-01-01..2008-12-31', sort: 'author-date', order: 'asc', per_page: '100', page: '1' }],
  ]);
  assert.deepEqual(progress, [
    { message: 'Checking @7…', bucket: 'core', requests: 1, requestBudget: 52, remaining: null, resetAt: null },
    { message: 'Listing owned public repositories…', bucket: 'core', requests: 2, requestBudget: 52, remaining: 41, resetAt: new Date(1770728400000).toISOString() },
    { message: 'Searching publicly indexed commits…', bucket: 'search', requests: 3, requestBudget: 52, remaining: null, resetAt: null },
  ]);
  assert.equal(result.collectedAt, now.toISOString());
  assert.equal(result.year, 2008);
  assert.deepEqual(result.weeks.at(-1), { start: '2008-12-29', end: '2008-12-31', status: 'partial', elapsedThrough: '2008-12-31' });
  assert.deepEqual(result.coverage, {
    status: 'partial', policy: 'browser-rest-v1',
    summary: 'Observed 0 public commits in the browser snapshot. Collection uses public commit search and a limited scan of owned default branches. Other branches and activity GitHub cannot attribute may be missing.',
    notices: [], observedCommitCount: 0, privateActivity: 'unavailable',
    windowStart: '2008-01-01T00:00:00.000Z', windowEndExclusive: '2009-01-01T00:00:00.000Z',
    observedThrough: '2008-12-31T23:59:59.999Z',
    requestsMade: 3, requestBudget: 52, ownedListingComplete: true, ownedRepositoriesListed: 0,
    histories: {}, attributionCounts: {}, search: { status: 'finished', requests: 1 }, rateLimit: null,
  });
});

test('rejects forged attribution and keeps duplicate ownership deterministic', async () => {
  const date = '2026-02-10T12:00:00Z';
  const base = commit('a', date);
  const own = { ...repository, id: 22, full_name: 'Fixture-User/week-tool', fork: false };
  const outside = { ...repository, id: 23, full_name: 'aaa/week-tool', fork: false };
  const trailer = 'Co-authored-by: Fixture <42+FiXtUrE-UsEr@users.noreply.github.com>';
  const entries = [
    { ...base, repository: outside },
    { ...base, repository: own },
    { ...base, repository: outside },
    { ...commit('b', date), author: { login: 'FIXTURE-USER' }, repository: own },
    { ...commit('c', date), author: { id: 42, login: 'renamed' }, repository: own },
    { ...commit('d', date), author: { id: 41, login }, repository: own },
    { ...commit('e', date, null), related: [], parents: [{}], committer: { id: 42, login }, repository: own },
    { ...commit('f', date, null), parents: [{}, {}], committer: { id: 41, login }, repository: own },
    ...[
      ['0', 'Subject\r\n  \r\n' + trailer, true],
      ['1', 'Subject\n\n' + trailer.replace('42+', '43+'), false],
      ['2', 'Subject\n\n' + trailer.replace('FiXtUrE-UsEr', 'other'), false],
      ['3', 'Subject\n\n' + trailer + '\n\nOther footer', false],
      ['4', 'Subject\n\nQuote: ' + trailer, false],
      ['5', 'Subject\n\n' + trailer + ' unsafe text', false],
    ].map(([sha, message, valid]) => {
      const row = commit(sha, date, null);
      return { ...row, repository: own, commit: { ...row.commit, message: message + (valid ? '\r\nSigned-off-by: Fixture' : '') } };
    }),
  ];
  const { fetcher } = mockGitHub(() => page(entries, entries.length));
  const result = await collectGitHub(login, year, { fetcher, now });
  assert.deepEqual(result.coverage.attributionCounts, { author: 3, 'co-author': 1 });
  assert.deepEqual(result.repositories.map(({ id, total }) => [id, total]), [[22, 4]]);
  const week = result.weeks.findIndex(item => item.start === '2026-02-09');
  assert.deepEqual(result.weeks[week], { start: '2026-02-09', end: '2026-02-15', status: 'partial', elapsedThrough: '2026-02-10' });
  assert.deepEqual(result.weeks[week + 1], { start: '2026-02-16', end: '2026-02-22', status: 'future', elapsedThrough: null });
  assert.deepEqual(result.repositories[0].counts.slice(week - 1, week + 2), [0, 4, null]);
});
