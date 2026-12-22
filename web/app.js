// SPDX-License-Identifier: GPL-3.0-or-later
import { makeChart } from './chart.js';
import { createPng, projectUrl } from './export.js';
import { renderInsights } from './insights.js';
import { createTimelineVideo } from './video.js';
import { bindLiveSource } from './live-source.js';

const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
const mobile = matchMedia('(max-width: 640px)');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sources = { real: 'data/real.json', mock: 'data/mock.json' };
const cached = new Map();
const chart = makeChart(byId('chart'), { onInspect: showInspection });
const dialog = byId('export-dialog');
const settingsPanel = byId('settings');

let dataset;
let displayedSource;
let settings;
let stats;
let highlighted = null;
let revealed = 0;
let displayedWeek;
let frame = null;
let loadRevision = 0;
let exportRevision = 0;
let png;
let previewUrl;
let videoRender;

function label(text, className) {
  const element = document.createElement('span');
  element.textContent = text;
  if (className) element.className = className;
  return element;
}

function weekLabel(week) {
  return date.formatRange(new Date(week.start + 'T00:00:00Z'), new Date(week.end + 'T00:00:00Z'));
}

function showInspection(data) {
  const tooltip = byId('inspect');
  tooltip.hidden = !data;
  if (!data) {
    byId('inspect-announcement').textContent = '';
    return;
  }
  const title = document.createElement('strong');
  title.textContent = weekLabel(data.week);
  const description = document.createElement('p');
  const state = {
    future: 'Future week',
    unknown: 'Activity unknown',
    partial: 'Partial coverage',
    covered: 'Covered week',
  }[data.week.status];
  description.textContent = data.week.status === 'future' || (data.week.status === 'unknown' && !data.total)
    ? state : state + ' · ' + number.format(data.visibleTotal) + ' shown of ' + number.format(data.total) + ' recorded';
  tooltip.replaceChildren(title, description);
  for (const item of data.items) {
    const row = document.createElement('p');
    row.textContent = item.fullName + ' · ' + number.format(item.count) + ' this week · ' + number.format(item.total) + ' recorded this year';
    tooltip.append(row);
  }
  if (data.keyboard) byId('inspect-announcement').textContent = [...tooltip.children].map(element => element.textContent).join('. ');
  tooltip.style.left = Math.max(12, Math.min(data.x + 14, innerWidth - tooltip.offsetWidth - 12)) + 'px';
  tooltip.style.top = Math.max(12, Math.min(data.y + 14, innerHeight - tooltip.offsetHeight - 12)) + 'px';
}

function readSettings() {
  const result = {};
  for (const input of settingsPanel.querySelectorAll('input, select')) {
    if (input.type === 'checkbox') result[input.id] = input.checked;
    else if (['number', 'range'].includes(input.type)) {
      const fallback = Number(input.min);
      const numeric = input.valueAsNumber || fallback;
      const value = input.type === 'number' ? Math.trunc(numeric) : numeric;
      result[input.id] = Math.max(Number(input.min), Math.min(Number(input.max), value));
    } else result[input.id] = input.value;
  }
  result.startWeek -= 1;
  result.endWeek = Math.max(result.startWeek, result.endWeek - 1);
  result.theme = document.documentElement.dataset.theme;
  result.compact = mobile.matches;
  return result;
}

function draw() {
  if (!dataset) return;
  settings = readSettings();
  document.body.dataset.palette = settings.palette;
  const model = chart.update(dataset, settings);
  chart.reveal(revealed);
  const visibleRepos = [...model.visibleSeries];
  if (!visibleRepos.some(item => item.id === highlighted)) highlighted = null;
  chart.highlight(highlighted);
  byId('chart-state').hidden = model.visibleTotal > 0;
  const selectedWeeks = model.weeks.slice(model.startWeek, model.endWeek + 1);
  let emptyMessage = 'No activity was recorded for this range.';
  if (model.total) emptyMessage = 'No repositories match these filters.';
  else if (selectedWeeks.every(week => week.status === 'future')) emptyMessage = 'This range is in the future.';
  else if (selectedWeeks.some(week => ['partial', 'unknown'].includes(week.status))) emptyMessage = 'No commits observed in this range. Coverage is incomplete.';
  byId('chart-state').textContent = emptyMessage;
  byId('chart-caption').textContent = settings.scale === 'linear' ? 'Weekly commits by repository' : 'Weekly commits · ribbon heights use a transformed scale';
  byId('visible-totals').textContent = number.format(model.visibleTotal) + ' shown · ' + number.format(model.total)
    + ' collected in the selected weeks · ' + stats.commits + ' in the full-year snapshot';
  byId('legend').replaceChildren(...visibleRepos
    .sort((a, b) => b.total - a.total)
    .map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(highlighted === item.id));
      button.title = item.fullName + ' · Highlight this repository in the chart. Select it again to restore equal emphasis.';
      const swatch = label('', 'swatch');
      swatch.style.backgroundColor = item.color;
      button.append(swatch, label(item.name));
      button.addEventListener('click', () => {
        highlighted = highlighted === item.id ? null : item.id;
        chart.highlight(highlighted);
        for (const other of byId('legend').children) other.setAttribute('aria-pressed', String(other === button && highlighted !== null));
      });
      return button;
    }));
}

function displayDataset(value) {
  if (dialog.open) dialog.close();
  if (!dataset && value.kind === 'public') byId('scale').value = 'sqrt';
  dataset = value;
  pause();
  highlighted = null;
  const observed = dataset.repositories.filter(repository => repository.total > 0);
  const profileTotal = dataset.coverage.profileContributions?.total;
  stats = {
    commits: number.format(observed.reduce((sum, repository) => sum + repository.total, 0)),
    repos: number.format(observed.length),
    weeks: number.format(dataset.weeks.filter((_, index) => observed.some(repository => repository.counts[index] > 0)).length),
    profileContributions: value.kind === 'public' && Number.isSafeInteger(profileTotal) && profileTotal >= 0
      ? number.format(profileTotal) : null,
  };
  byId('year').textContent = dataset.year;
  const subtitle = byId('subtitle');
  if (value.kind === 'mock') subtitle.textContent = 'Illustrative activity with bursts, gaps, and returning projects.';
  else {
    const name = document.createElement('strong');
    name.textContent = '@' + dataset.username;
    subtitle.replaceChildren('A week-by-week view of ', name, '’s public GitHub activity.');
  }
  byId('stat-commits').textContent = stats.commits;
  byId('profile-stat').hidden = stats.profileContributions === null;
  byId('stat-profile-contributions').textContent = stats.profileContributions ?? '—';
  const { status, histories, gitHistories } = dataset.coverage;
  const incomplete = value.kind === 'public' && status !== 'complete';
  byId('stat-commits-label').textContent = value.kind === 'mock' ? 'Illustrative commits' : 'Public commits collected';
  const knownHistories = Object.values(gitHistories ?? histories ?? {});
  const completeHistories = knownHistories.filter(history => history?.status === 'complete' || history?.status === 'empty').length;
  const historyLabel = gitHistories ? ' owned repository histories scanned' : ' discovered repository histories complete';
  const historyCoverage = incomplete && knownHistories.length
    ? ' · ' + number.format(completeHistories) + ' of ' + number.format(knownHistories.length) + historyLabel
    : '';
  const coverageLabel = value.kind === 'mock' ? 'Illustrative data' : incomplete ? 'Partial public snapshot · Full commit total unknown' : 'Public snapshot';
  const future = dataset.weeks.some(week => week.status === 'future') ? ' · Shaded bands indicate future weeks' : '';
  byId('chart-coverage').textContent = coverageLabel + historyCoverage + future;
  byId('stat-repos').textContent = stats.repos;
  byId('stat-weeks').textContent = stats.weeks;
  renderInsights(byId('insights'), dataset);
  byId('year-in-detail').hidden = false;
  const privateStatus = dataset.coverage.privateActivity === 'unavailable' ? ' Anonymous private activity is unavailable.' : '';
  const profileNote = stats.profileContributions
    ? ' GitHub’s profile total can include issues, pull requests, and other contributions as well as commits.'
    : '';
  byId('coverage').textContent = dataset.coverage.summary + privateStatus + profileNote;
  byId('source-status').textContent = '';
  for (const id of ['startWeek', 'endWeek', 'minActiveWeeks', 'scrub']) byId(id).max = dataset.weeks.length;
  byId('startWeek').value = 1;
  byId('endWeek').value = dataset.weeks.length;
  displayedWeek = undefined;
  changeReveal(dataset.weeks.length);
  draw();
  for (const id of ['open-preview', 'share', 'download-json']) byId(id).disabled = false;
  byId('render-video').disabled = false;
}

function validateDataset(value) {
  const statuses = ['covered', 'partial', 'unknown', 'future'];
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  function validDate(day) {
    if (typeof day !== 'string' || !datePattern.test(day)) return false;
    const parsed = new Date(day);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
  }
  if (!value || value.schemaVersion !== 1 || typeof value.username !== 'string'
    || !Number.isInteger(value.year) || !['mock', 'public'].includes(value.kind)
    || typeof value.coverage?.summary !== 'string'
    || !Array.isArray(value.weeks) || !value.weeks.length || value.weeks.length > 54
    || !value.weeks.every((week, index) => week && validDate(week.start) && validDate(week.end)
      && week.start <= week.end && statuses.includes(week.status)
      && (!index || value.weeks[index - 1].end < week.start))
    || !Array.isArray(value.repositories) || !value.repositories.every(repository => repository
      && ['string', 'number'].includes(typeof repository.id) && typeof repository.name === 'string'
      && typeof repository.fullName === 'string' && Number.isSafeInteger(repository.total) && repository.total >= 0
      && Array.isArray(repository.counts) && repository.counts.length === value.weeks.length
      && repository.counts.every((count, index) => count === null || (value.weeks[index].status !== 'future'
        && Number.isSafeInteger(count) && count >= 0))
      && repository.counts.reduce((sum, count) => sum + (count ?? 0), 0) === repository.total)
    || new Set(value.repositories.map(repository => String(repository.id).normalize('NFC'))).size !== value.repositories.length) {
    throw new Error('Choose a GitHub Wrapped JSON file using schema version 1.');
  }
  return value;
}

async function load(source) {
  liveSource.cancel();
  const revision = ++loadRevision;
  if (!dataset) {
    for (const id of ['open-preview', 'share', 'download-json']) byId(id).disabled = true;
  }
  try {
    if (!cached.has(source)) {
      const embedded = source === 'real' ? byId('bundled-snapshot').textContent : '';
      if (embedded) {
        cached.set(source, validateDataset(JSON.parse(embedded)));
      } else {
        const response = await fetch(sources[source]);
        if (!response.ok) throw new Error('Local snapshot unavailable. Choose Illustrative data or import a saved JSON file.');
        cached.set(source, validateDataset(await response.json()));
      }
    }
    if (revision === loadRevision) {
      displayDataset(cached.get(source));
      displayedSource = source;
      byId('dataset-source').value = source;
    }
  } catch (error) {
    if (revision !== loadRevision) return;
    if (dataset) {
      byId('dataset-source').value = displayedSource;
      byId('source-status').textContent = error.message;
    } else {
      byId('chart-state').hidden = false;
      byId('chart-state').textContent = error.message;
    }
  }
}

function pause() {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  const button = byId('play');
  button.textContent = '▶';
  button.setAttribute('aria-label', 'Play year');
  button.title = 'Play the chart animation for the selected weeks.';
}

function changeReveal(count) {
  if (!dataset) return;
  revealed = count;
  chart.reveal(count);
  const index = Math.floor(count);
  if (index === displayedWeek) return;
  displayedWeek = index;
  byId('scrub').value = index;
  byId('week-label').textContent = count >= dataset.weeks.length ? 'Full year' : index ? weekLabel(dataset.weeks[index - 1]) : 'Start';
}

function play() {
  if (!dataset) return;
  if (frame !== null) return pause();
  const start = chart.model.startWeek;
  const end = chart.model.endWeek + 1;
  if (reduceMotion.matches) return changeReveal(end);
  if (revealed >= end || revealed < start) changeReveal(start);
  const button = byId('play');
  button.textContent = 'Ⅱ';
  button.setAttribute('aria-label', 'Pause year');
  button.title = 'Pause the chart animation at the current week.';
  let last;
  function advance(time) {
    const speed = Number(byId('speed').value);
    changeReveal(Math.min(end, revealed + (time - (last ?? time)) * speed * dataset.weeks.length / 9500));
    last = time;
    if (revealed >= end) pause();
    else frame = requestAnimationFrame(advance);
  }
  frame = requestAnimationFrame(advance);
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function filename(extension, snapshot = dataset) {
  return 'github-wrapped-' + snapshot.username + '-' + snapshot.year + '.' + extension;
}

async function renderVideo() {
  if (videoRender) {
    videoRender.abort();
    return;
  }
  if (!dataset) return;
  pause();
  const snapshot = dataset;
  const button = byId('render-video');
  const renderTitle = button.title;
  const status = byId('video-status');
  const controller = new AbortController();
  videoRender = controller;
  button.textContent = 'Cancel video';
  button.title = 'Stop rendering the video.';
  status.textContent = 'Rendering the selected weeks. Keep this tab active.';
  try {
    const { blob, extension } = await createTimelineVideo(snapshot, settings, {
      stats, highlighted, speed: Number(byId('speed').value), signal: controller.signal,
    });
    download(blob, filename(extension, snapshot));
    status.textContent = extension.toUpperCase() + ' downloaded.';
  } catch (error) {
    status.textContent = controller.signal.aborted ? 'Video rendering cancelled.' : error.message;
  } finally {
    videoRender = undefined;
    button.textContent = 'Render video';
    button.title = renderTitle;
  }
}

function postText() {
  const description = dataset.kind === 'mock' ? 'An illustration of GitHub Wrapped' : '@' + dataset.username + '’s ' + dataset.year + ' on GitHub';
  const scope = dataset.kind === 'public' && dataset.coverage.status !== 'complete' ? ' (partial public snapshot)' : '';
  return description + scope + '. Explore GitHub Wrapped at ' + projectUrl;
}

async function updatePreview() {
  const revision = ++exportRevision;
  png = undefined;
  byId('save-png').disabled = true;
  byId('share-file').disabled = true;
  const image = byId('preview-image');
  image.removeAttribute('src');
  if (previewUrl) URL.revokeObjectURL(previewUrl);
  byId('export-status').textContent = 'Preparing PNG…';
  try {
    const blob = await createPng(dataset, settings, { composition: byId('export-style').value, stats, revealed, highlighted });
    if (revision !== exportRevision) return;
    png = blob;
    previewUrl = URL.createObjectURL(blob);
    image.src = previewUrl;
    byId('save-png').disabled = false;
    byId('share-file').disabled = false;
    byId('export-status').textContent = '';
  } catch (error) {
    if (revision === exportRevision) byId('export-status').textContent = error.message;
  }
}

function preview() {
  if (!dataset) return;
  pause();
  dialog.showModal();
  updatePreview();
}

const liveSource = bindLiveSource({
  validateDataset,
  onBundled: () => load('real'),
  onStart() {
    if (dataset) {
      ++loadRevision;
      byId('dataset-source').value = displayedSource;
    }
  },
  onDataset(value) {
    ++loadRevision;
    const select = byId('dataset-source');
    let option = select.querySelector('option[value="live"]');
    if (!option) {
      option = new Option('', 'live');
      option.title = 'Show the public GitHub activity snapshot collected in this browser.';
      select.add(option);
    }
    option.textContent = 'Browser · @' + value.username + ' · ' + value.year;
    cached.set('live', value);
    displayDataset(value);
    displayedSource = 'live';
    select.value = 'live';
  },
});

byId('dataset-source').addEventListener('change', event => load(event.target.value));
byId('import').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  liveSource.cancel();
  const revision = ++loadRevision;
  try {
    const value = validateDataset(JSON.parse(await file.text()));
    if (revision !== loadRevision) return;
    displayDataset(value);
    const select = byId('dataset-source');
    select.querySelector('option[value="imported"]')?.remove();
    const option = new Option('Imported snapshot', 'imported');
    option.title = 'Show the activity snapshot loaded from the imported JSON file.';
    select.add(option);
    cached.set('imported', value);
    displayedSource = 'imported';
    select.value = 'imported';
  } catch (error) {
    if (revision === loadRevision) byId('source-status').textContent = 'Import failed. ' + error.message;
  } finally {
    byId('import').value = '';
  }
});
byId('download-json').addEventListener('click', () => {
  if (dataset) download(new Blob([JSON.stringify(dataset, null, 2)], { type: 'application/json' }), filename('json'));
});
byId('theme').addEventListener('click', event => {
  const current = document.documentElement.dataset.theme;
  const light = current === 'dark';
  document.documentElement.dataset.theme = light ? 'light' : 'dark';
  event.currentTarget.textContent = light ? '☾' : '☼';
  const nextMode = light ? 'dark' : 'light';
  event.currentTarget.setAttribute('aria-label', 'Switch to ' + nextMode + ' mode');
  event.currentTarget.title = 'Switch the page and chart to ' + nextMode + ' mode.';
  draw();
});
for (const button of document.querySelectorAll('[data-concept-choice]')) {
  button.addEventListener('click', () => {
    const concept = button.dataset.conceptChoice;
    document.body.dataset.concept = concept;
    for (const other of document.querySelectorAll('[data-concept-choice]')) other.setAttribute('aria-pressed', String(other === button));
    settingsPanel.open = concept === 'studio';
  });
}
settingsPanel.addEventListener('input', event => {
  if (['startWeek', 'endWeek'].includes(event.target.id)) pause();
  draw();
});
mobile.addEventListener('change', draw);
byId('play').addEventListener('click', play);
byId('restart').addEventListener('click', () => {
  if (!dataset) return;
  pause();
  changeReveal(chart.model.startWeek);
  play();
});
byId('full-view').addEventListener('click', () => {
  if (!dataset) return;
  pause();
  changeReveal(dataset.weeks.length);
});
byId('scrub').addEventListener('input', event => {
  pause();
  changeReveal(Number(event.target.value));
});
byId('open-preview').addEventListener('click', preview);
byId('render-video').addEventListener('click', renderVideo);
byId('share').addEventListener('click', preview);
byId('close-preview').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => {
  exportRevision += 1;
  if (previewUrl) URL.revokeObjectURL(previewUrl);
});
byId('export-style').addEventListener('change', updatePreview);
byId('save-png').addEventListener('click', () => {
  if (png) download(png, filename('png'));
});
byId('share-file').addEventListener('click', async () => {
  if (!png) return;
  const file = new File([png], filename('png'), { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text: postText() });
    else {
      download(png, filename('png'));
      byId('export-status').textContent = 'Image downloaded. Attach it to your post.';
    }
  } catch (error) {
    if (error.name !== 'AbortError') byId('export-status').textContent = 'Sharing failed. Use Download PNG to save the image.';
  }
});
byId('copy-post').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(postText());
    byId('export-status').textContent = 'Post text copied.';
  } catch {
    byId('export-status').textContent = postText();
  }
});
const initial = new URLSearchParams(location.search);
for (const select of document.querySelectorAll('select')) {
  const describeSelection = () => {
    select.title = select.selectedOptions[0].title;
  };
  select.addEventListener('pointerenter', describeSelection);
  select.addEventListener('input', describeSelection);
}
const concept = initial.get('concept');
for (const button of document.querySelectorAll('[data-concept-choice]')) {
  if (button.dataset.conceptChoice === concept) button.click();
}
for (const id of ['palette', 'layout']) {
  const select = byId(id);
  const value = initial.get(id);
  if ([...select.options].some(option => option.value === value)) select.value = value;
}
load(initial.get('data') === 'mock' ? 'mock' : 'real');
