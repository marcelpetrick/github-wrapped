// SPDX-License-Identifier: GPL-3.0-or-later

const dayMilliseconds = 86_400_000;
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function card(title, value, detail) {
  const article = element('article', undefined, 'insight-card');
  article.append(
    element('h3', title),
    element('p', value, 'insight-value'),
    element('p', detail, 'insight-detail'),
  );
  return article;
}

function compareRepositories(a, b) {
  return a.fullName.normalize('NFC').localeCompare(b.fullName.normalize('NFC'));
}

function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return null;
  return parsed.getTime() / dayMilliseconds;
}

function dateRange(first, last) {
  return date.formatRange(new Date(first * dayMilliseconds), new Date(last * dayMilliseconds));
}

function activityDays(repository, year) {
  if (!Array.isArray(repository.activityDates)) return [];
  const parsed = repository.activityDates
    .filter(day => typeof day === 'string' && day.startsWith(year + '-'))
    .map(parseDay).filter(day => day !== null);
  return [...new Set(parsed)].sort((a, b) => a - b);
}

function longestStreak(days) {
  let first = days[0];
  let best = { first, last: first, length: 1 };
  for (let index = 1; index < days.length; index++) {
    const day = days[index];
    if (day - days[index - 1] > 1) first = day;
    const length = day - first + 1;
    if (length > best.length) best = { first, last: day, length };
  }
  return best;
}

function countPauses(days) {
  let count = 0;
  let longest = 0;
  for (let index = 1; index < days.length; index++) {
    const gap = days[index] - days[index - 1] - 1;
    if (gap > 0) {
      count++;
      longest = Math.max(longest, gap);
    }
  }
  return { count, longest };
}

function mostActive(repositories) {
  const article = element('article', undefined, 'insight-card insight-card-wide');
  article.append(element('h3', 'Most active repositories'));
  const ranked = repositories.filter(repository => repository.total > 0)
    .sort((a, b) => b.total - a.total || compareRepositories(a, b))
    .slice(0, 5);
  if (!ranked.length) {
    article.append(element('p', 'No commits recorded.', 'insight-detail'));
    return article;
  }
  const list = element('ol', undefined, 'insight-ranking');
  for (const repository of ranked) {
    const row = element('li');
    const name = element('span', repository.name);
    name.title = repository.fullName;
    row.append(name, element('strong', number.format(repository.total)));
    list.append(row);
  }
  article.append(list, element('p', 'Recorded commits in the year', 'insight-detail'));
  return article;
}

function mostPopular(repositories, field, title, unit) {
  const ranked = repositories.filter(repository => Number.isSafeInteger(repository[field]) && repository[field] >= 0)
    .sort((a, b) => b[field] - a[field] || compareRepositories(a, b));
  if (!ranked.length) return card(title, 'Unavailable', 'This snapshot has no public repository totals.');
  const leader = ranked[0];
  const count = leader[field];
  return card(title, leader.name, number.format(count) + ' public ' + (count === 1 ? unit : unit + 's') + ' at collection');
}

function busiestWeek(dataset) {
  let peak = 0;
  let peakWeek;
  for (const [index, week] of dataset.weeks.entries()) {
    const total = dataset.repositories.reduce((sum, repository) => sum + (repository.counts[index] ?? 0), 0);
    if (total > peak) {
      peak = total;
      peakWeek = week;
    }
  }
  if (!peakWeek) return card('Busiest recorded week', 'No activity', 'No commits recorded in this snapshot.');
  const range = dateRange(parseDay(peakWeek.start), parseDay(peakWeek.end));
  return card('Busiest recorded week', number.format(peak) + ' commits', range);
}

export function renderInsights(root, dataset) {
  const dailyRows = dataset.repositories.map(repository => ({
    repository,
    days: activityDays(repository, dataset.year),
  })).filter(row => row.days.length);
  const days = [...new Set(dailyRows.flatMap(row => row.days))].sort((a, b) => a - b);
  const streak = days.length ? longestStreak(days) : null;
  const streakCard = streak
    ? card('Longest observed streak', number.format(streak.length) + (streak.length === 1 ? ' day' : ' days'), dateRange(streak.first, streak.last))
    : card('Longest observed streak', 'Unavailable', 'This snapshot has no daily commit dates.');

  const rankedPauses = dailyRows.map(({ repository, days }) => ({ repository, ...countPauses(days) }))
    .filter(row => row.count > 0)
    .sort((a, b) => b.count - a.count || b.longest - a.longest || compareRepositories(a.repository, b.repository));
  const leader = rankedPauses[0];
  let pauseCard = card('Most observed pauses', 'Unavailable', 'This snapshot has no daily commit dates.');
  if (leader) {
    const pauses = number.format(leader.count) + (leader.count === 1 ? ' pause' : ' pauses');
    const gap = number.format(leader.longest) + (leader.longest === 1 ? ' day' : ' days');
    pauseCard = card('Most observed pauses', leader.repository.name, pauses + ' between active days. Longest gap ' + gap + '.');
  } else if (days.length) {
    pauseCard = card('Most observed pauses', 'None recorded', 'A pause is a gap of at least one full day between recorded active days in a repository.');
  }

  const grid = element('div', undefined, 'insights-grid');
  grid.append(
    mostActive(dataset.repositories),
    streakCard,
    pauseCard,
    mostPopular(dataset.repositories, 'stargazerCount', 'Most stars', 'star'),
    mostPopular(dataset.repositories, 'forkCount', 'Most forks', 'fork'),
    busiestWeek(dataset),
  );
  let note = 'Activity uses recorded commits in UTC. A pause is a gap of at least one full day between recorded active days in a repository. Stars and forks are public totals for repositories in the snapshot.';
  if (dataset.kind === 'mock') note = 'These insights use illustrative activity. Daily dates and public repository totals are unavailable in the sample.';
  else if (dataset.coverage.status !== 'complete') note += ' Partial coverage can change streaks, pauses, and rankings.';
  root.replaceChildren(grid, element('p', note, 'insight-note'));
}
