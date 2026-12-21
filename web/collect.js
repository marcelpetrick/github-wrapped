// SPDX-License-Identifier: GPL-3.0-or-later

export const collectionPolicy = 'browser-rest-v1';

const api = 'https://api.github.com';
const dayMs = 86_400_000;
const maxRequests = 52;
const maxHistoryRequests = 16;
const pageSize = 100;
const searchCap = 1000;
const formatNumber = new Intl.NumberFormat('en');

class CollectionError extends Error {
  constructor(code, message, resetAt = null) {
    super(message);
    this.code = code;
    this.resetAt = resetAt;
  }
}

function dayString(day) {
  return new Date(day).toISOString().slice(0, 10);
}

function headerNumber(headers, name) {
  const value = headers.get(name);
  return value !== null && value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;
}

function hasNext(response) {
  return /rel="next"/.test(response.headers.get('Link') ?? '');
}

function loginMatches(actor, user) {
  if (actor?.id != null && user.id != null) return actor.id === user.id;
  return actor?.login?.toLowerCase() === user.login.toLowerCase();
}

function attribution(commit, user) {
  if (loginMatches(commit.author, user)) return 'author';
  if (commit.parents?.length > 1 && loginMatches(commit.committer, user)) return 'merge-committer';
  if (user.id == null) return null;
  const trailers = (commit.commit?.message ?? '').trim().split(/\r?\n\s*\r?\n/).at(-1);
  const knownEmail = `${user.id}+${user.login.toLowerCase()}@users.noreply.github.com`;
  const coauthors = trailers.matchAll(/^Co-authored-by:[^<>\r\n]*<([^<>\s]+)>\s*$/gim);
  for (const [, email] of coauthors) {
    if (email.toLowerCase() === knownEmail) return 'co-author';
  }
  return null;
}

function repositoryOrder(left, right, username) {
  return Number(Boolean(left.fork)) - Number(Boolean(right.fork))
    || Number(right.fullName.split('/')[0].toLowerCase() === username)
      - Number(left.fullName.split('/')[0].toLowerCase() === username)
    || left.fullName.localeCompare(right.fullName, 'en');
}

function weeklySnapshot({ user, year, now, firstDay, yearEnd, stopDay, commits, repositories, notices, meta }) {
  const weeks = [];
  const weekForDate = new Map();
  const observedDays = new Set([...commits.values()].map(({ day }) => day));
  for (let start = firstDay; start < yearEnd;) {
    const weekday = new Date(start).getUTCDay();
    const end = Math.min(start + ((7 - weekday) % 7) * dayMs, yearEnd - dayMs);
    let status = start > stopDay ? 'future' : meta.search.status === 'finished' ? 'partial' : 'unknown';
    for (let day = start; day <= end; day += dayMs) {
      weekForDate.set(day, weeks.length);
      if (observedDays.has(day)) status = 'partial';
    }
    weeks.push({
      start: dayString(start), end: dayString(end), status,
      elapsedThrough: status === 'future' ? null : dayString(Math.min(stopDay, end)),
    });
    start = end + dayMs;
  }

  const rows = new Map();
  for (const { repositoryId, day } of commits.values()) {
    if (!rows.has(repositoryId)) {
      rows.set(repositoryId, {
        ...repositories.get(repositoryId),
        counts: weeks.map(week => week.status === 'future' ? null : 0),
        total: 0,
        activityDates: new Set(),
      });
    }
    const row = rows.get(repositoryId);
    row.counts[weekForDate.get(day)]++;
    row.total++;
    row.activityDates.add(dayString(day));
  }

  const summary = [
    `Observed ${formatNumber.format(commits.size)} public commits in the browser snapshot.`,
    'Collection uses public commit search and a limited scan of owned default branches. Other branches and activity GitHub cannot attribute may be missing.',
    ...notices,
  ].join(' ');
  return {
    schemaVersion: 1, kind: 'public', username: user.login, year, collectedAt: now.toISOString(), weeks,
    repositories: [...rows.values()]
      .map(row => ({ ...row, activityDates: [...row.activityDates].sort() }))
      .sort((a, b) => b.total - a.total || a.fullName.localeCompare(b.fullName, 'en')),
    coverage: {
      status: 'partial', policy: collectionPolicy, summary, notices: [...notices],
      observedCommitCount: commits.size, privateActivity: 'unavailable',
      windowStart: new Date(firstDay).toISOString(), windowEndExclusive: new Date(yearEnd).toISOString(),
      observedThrough: new Date(Math.min(now.getTime(), yearEnd - 1)).toISOString(),
      ...meta,
    },
  };
}

export async function collectGitHub(username, year, {
  fetcher = globalThis.fetch, onProgress = () => {}, signal, now = new Date(),
} = {}) {
  const handle = typeof username === 'string' ? username.trim().replace(/^@/, '') : '';
  if (!/^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(handle) || handle.includes('--')) {
    throw new CollectionError('invalid-username', 'Enter a valid GitHub username.');
  }
  if (!Number.isInteger(year) || year < 2008 || year > now.getUTCFullYear()) {
    throw new CollectionError('invalid-year', 'Choose an elapsed GitHub activity year.');
  }

  const firstDay = Date.UTC(year, 0, 1);
  const yearEnd = Date.UTC(year + 1, 0, 1);
  const stopDay = Math.floor(Math.min(now.getTime(), yearEnd - 1) / dayMs) * dayMs;
  const commits = new Map();
  const repositories = new Map();
  const notices = new Set();
  const limits = {};
  const blocked = new Map();
  const histories = {};
  const attributionCounts = {};
  let requests = 0;
  let activityRequests = 0;
  let historyRequests = 0;
  let searchRequests = 0;
  let ownedListingComplete = false;
  let searchComplete = true;
  let lastError;

  async function get(path, params, bucket, message, optionalStatuses = []) {
    signal?.throwIfAborted();
    if (blocked.has(bucket)) throw blocked.get(bucket);
    if (requests >= maxRequests) {
      throw new CollectionError('budget', 'This snapshot reached its browser request budget.');
    }
    const timeout = AbortSignal.timeout(15_000);
    const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const url = new URL(path, api);
    url.search = new URLSearchParams(params);
    requests++;
    onProgress({
      message, requests, requestBudget: maxRequests, bucket,
      remaining: limits[bucket]?.remaining ?? null, resetAt: limits[bucket]?.resetAt ?? null,
    });

    let response;
    try {
      response = await fetcher(url, { signal: requestSignal, credentials: 'omit', headers: { Accept: 'application/vnd.github+json' } });
    } catch (error) {
      signal?.throwIfAborted();
      throw new CollectionError('unavailable', 'GitHub could not be reached. Check the connection and try again.');
    }

    const remaining = headerNumber(response.headers, 'x-ratelimit-remaining');
    const reset = headerNumber(response.headers, 'x-ratelimit-reset');
    const retryAfter = headerNumber(response.headers, 'retry-after');
    const resetAtMs = retryAfter !== null ? now.getTime() + retryAfter * 1000 : reset === null ? null : reset * 1000;
    const resetAt = resetAtMs === null ? null : new Date(resetAtMs).toISOString();
    limits[bucket] = { remaining, resetAt };
    const rateError = new CollectionError('rate-limited', 'GitHub’s public API request limit was reached.', resetAt);
    if (remaining === 0) blocked.set(bucket, rateError);
    if (!response.ok) {
      const rateMessage = response.status === 403
        ? (await response.json().catch(() => ({})))?.message ?? '' : '';
      if (response.status === 429 || (response.status === 403
        && (remaining === 0 || retryAfter !== null || /rate limit/i.test(rateMessage)))) {
        blocked.set(bucket, rateError);
        throw rateError;
      }
      if (optionalStatuses.includes(response.status)) return { response, body: null };
      if (response.status === 404) throw new CollectionError('not-found', 'GitHub could not find this public username.');
      throw new CollectionError('unavailable', `GitHub returned HTTP ${response.status}. Try again later.`);
    }
    const body = await response.json().catch(() => null);
    if (body === null) throw new CollectionError('unavailable', 'GitHub returned an unreadable response.');
    return { response, body };
  }

  function rememberRepository(repository) {
    if (repository?.id == null || typeof repository.full_name !== 'string'
      || typeof repository.name !== 'string') return null;
    const id = repository.id;
    if (!repositories.has(id)) {
      repositories.set(id, {
        id, name: repository.name, fullName: repository.full_name,
        fork: repository.fork ?? null, language: repository.language ?? null,
        createdAt: repository.created_at ?? null, defaultBranch: repository.default_branch ?? null,
        stargazerCount: repository.stargazers_count ?? null, forkCount: repository.forks_count ?? null,
      });
    }
    return id;
  }

  const account = await get(`/users/${handle}`, {}, 'core', `Checking @${handle}…`);
  if (typeof account.body.login !== 'string' || account.body.type === 'Organization') {
    throw new CollectionError('not-found', 'Enter the username of a public GitHub user account.');
  }
  const user = account.body;

  function record(commit, repositoryId) {
    if (repositoryId === null || typeof commit.sha !== 'string' || !commit.sha) return;
    const time = Date.parse(commit.commit?.author?.date ?? '');
    if (!Number.isFinite(time) || time < firstDay || time >= yearEnd || time > now.getTime()) return;
    const reason = attribution(commit, user);
    if (!reason) return;
    const previous = commits.get(commit.sha);
    if (previous && repositoryOrder(repositories.get(previous.repositoryId),
      repositories.get(repositoryId), user.login.toLowerCase()) <= 0) return;
    commits.set(commit.sha, { repositoryId, day: Math.floor(time / dayMs) * dayMs, reason });
  }

  function note(error) {
    signal?.throwIfAborted();
    if (!(error instanceof CollectionError)) throw error;
    lastError = error;
    notices.add(error.message);
  }

  const owned = [];
  try {
    let page = 1;
    while (true) {
      const { response, body } = await get(`/users/${user.login}/repos`, {
        type: 'owner', sort: 'pushed', per_page: pageSize, page,
      }, 'core', 'Listing owned public repositories…');
      if (!Array.isArray(body)) throw new CollectionError('unavailable', 'GitHub returned an unreadable repository list.');
      for (const repo of body) {
        const repositoryId = rememberRepository(repo);
        if (repositoryId !== null) owned.push(repositoryId);
      }
      if (!hasNext(response)) {
        ownedListingComplete = true;
        break;
      }
      page++;
    }
  } catch (error) {
    note(error);
  }

  async function search(start, end) {
    const query = `author:${user.login} author-date:${dayString(start)}..${dayString(end)}`;
    let page = 1;
    while (true) {
      if (searchRequests >= 10) throw new CollectionError('budget', 'Commit search reached its browser request budget.');
      searchRequests++;
      const { response, body } = await get('/search/commits', {
        q: query, sort: 'author-date', order: 'asc', per_page: pageSize, page,
      }, 'search', 'Searching publicly indexed commits…');
      if (!Array.isArray(body.items)) throw new CollectionError('unavailable', 'GitHub returned an unreadable commit search.');
      activityRequests++;
      for (const commit of body.items) record(commit, rememberRepository(commit.repository));
      if (page === 1 && body.total_count > searchCap && start < end) {
        const middle = start + Math.floor((end - start) / (2 * dayMs)) * dayMs;
        await search(start, middle);
        await search(middle + dayMs, end);
        return;
      }
      if (body.incomplete_results || body.total_count > searchCap) {
        searchComplete = false;
        notices.add('GitHub returned incomplete commit search results.');
      }
      if (!hasNext(response) || page * pageSize >= searchCap) return;
      page++;
    }
  }

  try {
    await search(firstDay, stopDay);
  } catch (error) {
    searchComplete = false;
    note(error);
  }

  for (const repositoryId of owned) {
    const { fullName } = repositories.get(repositoryId);
    const path = '/repos/' + fullName.split('/').map(encodeURIComponent).join('/') + '/commits';
    let page = 1;
    histories[fullName] = { status: 'partial', branch: 'default' };
    try {
      while (true) {
        if (historyRequests >= maxHistoryRequests) throw new CollectionError('budget', 'Owned default-branch history reached its browser request budget.');
        historyRequests++;
        const { response, body } = await get(path, {
          since: new Date(firstDay).toISOString(),
          until: new Date(Math.min(now.getTime(), yearEnd - 1)).toISOString(),
          per_page: pageSize, page,
        }, 'core', `Checking ${fullName}…`, [404, 409]);
        if (response.status === 404) {
          notices.add('Some listed repositories were no longer accessible.');
          break;
        }
        if (response.status === 409) {
          histories[fullName].status = 'empty';
          activityRequests++;
          break;
        }
        if (!Array.isArray(body)) throw new CollectionError('unavailable', 'GitHub returned an unreadable commit history.');
        activityRequests++;
        for (const commit of body) record(commit, repositoryId);
        if (!hasNext(response)) {
          histories[fullName].status = 'complete';
          break;
        }
        page++;
      }
    } catch (error) {
      note(error);
      break;
    }
  }

  if (!activityRequests) {
    const rateError = [...blocked.values()][0];
    throw rateError ?? (lastError?.code === 'unavailable' ? lastError
      : new CollectionError('unavailable', 'GitHub did not return usable public activity. Try again later.'));
  }

  for (const name of owned.map(id => repositories.get(id).fullName)) {
    histories[name] ??= { status: 'not checked', branch: 'default' };
  }
  for (const { reason } of commits.values()) attributionCounts[reason] = (attributionCounts[reason] ?? 0) + 1;
  const rateLimit = blocked.size ? limits[blocked.keys().next().value] : null;
  return weeklySnapshot({
    user, year, now, firstDay, yearEnd, stopDay, commits, repositories, notices,
    meta: {
      requestsMade: requests, requestBudget: maxRequests, ownedListingComplete,
      ownedRepositoriesListed: owned.length, histories, attributionCounts,
      search: { status: searchComplete ? 'finished' : 'partial', requests: searchRequests },
      rateLimit,
    },
  });
}
