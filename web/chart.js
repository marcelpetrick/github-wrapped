// SPDX-License-Identifier: GPL-3.0-or-later

const svgNamespace = 'http://www.w3.org/2000/svg';
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export const palettes = Object.freeze({
  pastel: ['#9ea4e3', '#68b7af', '#ed9a83', '#79a7cf', '#d2a96d', '#a8bb87', '#ce90b4', '#91bcd5', '#bbb0dc', '#c4aa8d', '#83b39a', '#eaafbc'],
  ocean: ['#658ed5', '#60becc', '#829fe2', '#4a9bac', '#b2bded', '#78b6db', '#62aaa2', '#8ccbd3', '#557cbe', '#a8d1d2', '#74acc2', '#90b2e4'],
  aurora: ['#7acda6', '#9c92e9', '#77b9e8', '#dda0d4', '#93d4c6', '#c2a8e9', '#aecc7d', '#88a6ee', '#eea0ab', '#6bbbad', '#c3dca9', '#abb7e7'],
  mono: ['#25354d', '#8e9eb3', '#4a5e79', '#ccd6e2', '#617792', '#a4b4c8', '#3b4e68', '#788ba3', '#b8c5d5', '#526984', '#71839a', '#dbe3eb'],
  neon: ['#a997fc', '#69e1ae', '#fd97bb', '#71d5ed', '#fbad76', '#b5c967', '#da8ef0', '#7ba8fe', '#f4c86e', '#79dcda', '#f68c99', '#a7df78'],
  nightfall: ['#69d3ea', '#9d8aff', '#f3a5db', '#72a9ff', '#81e5c1', '#b4a1ef', '#59bccb', '#c2b9fb', '#ffb8d3', '#8494fb', '#a4e1f7', '#93dbc5'],
});

const defaults = {
  topN: 6, minCommits: 2, minActiveWeeks: 1, scale: 'linear', layout: 'centered',
  palette: 'pastel', opacity: .8, labels: true, smoothing: true, theme: 'light',
  weeklyGuides: false,
};

const themes = {
  light: { axis: '#58637b', line: '#d9deeb', baseline: '#b7c1d5', future: '#e9edf6', label: '#18243d' },
  dark: { axis: '#aab4ca', line: '#303c56', baseline: '#566681', future: '#28334a', label: '#111b2e' },
};

function svgElement(name, attributes = {}, content) {
  const node = document.createElementNS(svgNamespace, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (content !== undefined) node.textContent = content;
  return node;
}

function compareIds(a, b) {
  return a.id < b.id ? -1 : Number(a.id > b.id);
}

function colorSlots(repositories, colors) {
  const usedSlots = new Set();
  return new Map(repositories.map(repository => {
    let hash = 2166136261;
    for (const character of String(repository.id).normalize('NFC')) {
      hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
    }
    let slot = (hash >>> 0) % colors.length;
    if (usedSlots.size < colors.length) {
      while (usedSlots.has(slot)) slot = (slot + 1) % colors.length;
      usedSlots.add(slot);
    }
    return [repository.id, colors[slot]];
  }));
}

function prepareModel(dataset, settings) {
  const repositories = [...dataset.repositories].sort(compareIds);
  const weeks = dataset.weeks;
  const startWeek = Math.min(weeks.length - 1, Math.max(0, settings.startWeek ?? 0));
  const endWeek = Math.min(weeks.length - 1, Math.max(startWeek, settings.endWeek ?? weeks.length - 1));
  const colors = palettes[settings.palette] ?? palettes.pastel;
  const slots = colorSlots(repositories, colors);
  const series = repositories.map(repository => ({
    ...repository,
    color: slots.get(repository.id),
    activeWeeks: repository.counts.filter(count => count > 0).length,
    values: Array(weeks.length).fill(0),
  }));
  const eligible = series.filter(repository => repository.total >= settings.minCommits
    && repository.activeWeeks >= settings.minActiveWeeks);
  const visibleRepositories = new Set();
  const top = Array.from({ length: weeks.length }, (_, index) => {
    if (index < startWeek || index > endWeek) return [];
    const ranked = eligible.filter(repository => repository.counts[index] > 0)
      .sort((a, b) => b.counts[index] - a.counts[index] || compareIds(a, b))
      .slice(0, settings.topN);
    for (const repository of ranked) {
      repository.values[index] = repository.counts[index];
      visibleRepositories.add(repository);
    }
    return ranked;
  });
  const observed = weeks.map((_, index) => series.reduce((sum, repository) => sum + (repository.counts[index] ?? 0), 0));
  const visible = top.map((repositories, index) => repositories.reduce((sum, repository) => sum + repository.counts[index], 0));
  const total = observed.slice(startWeek, endWeek + 1).reduce((sum, count) => sum + count, 0);
  const visibleTotal = visible.slice(startWeek, endWeek + 1).reduce((sum, count) => sum + count, 0);
  const visibleSeries = series.filter(repository => visibleRepositories.has(repository));
  return { weeks, visibleSeries, top, observed, visible, total, visibleTotal, startWeek, endWeek };
}

function defineGeometry(model, settings) {
  const width = settings.compact ? 660 : 1200;
  const height = 450;
  const left = 20;
  const top = 18;
  const right = width - 20;
  const bottom = height - 52;
  const step = (right - left) / (model.endWeek - model.startWeek + 1);
  const x = index => left + (index - model.startWeek) * step;
  const scale = settings.scale === 'sqrt' ? Math.sqrt : settings.scale === 'log' ? Math.log1p : value => value;
  const { visibleSeries: series, startWeek, endWeek } = model;
  const lengths = model.weeks.map((_, index) => series.reduce((sum, repository) => sum + scale(repository.values[index]), 0));
  const max = Math.max(1, ...lengths.slice(startWeek, endWeek + 1));
  const centered = settings.layout !== 'stacked';
  const activityY = value => bottom - (bottom - top) * value / max;
  const bases = lengths.map(length => centered ? (max - length) / 2 : 0);
  const boundaryWeight = (repository, index) => {
    if (index <= startWeek) return scale(repository.values[startWeek]);
    if (index > endWeek) return scale(repository.values[endWeek]);
    const previous = scale(repository.values[index - 1]);
    const next = scale(repository.values[index]);
    return previous && next ? (previous + next) / 2 : 0;
  };
  const boundaryBases = model.weeks.concat(null).map((_, index) => {
    const length = series.reduce((sum, repository) => sum + boundaryWeight(repository, index), 0);
    return centered ? (max - length) / 2 : 0;
  });
  const layers = series.map(repository => {
    const edges = boundaryBases.map((base, index) => {
      const lower = activityY(base);
      boundaryBases[index] += boundaryWeight(repository, index);
      return { upper: activityY(boundaryBases[index]), lower };
    });
    const points = repository.values.map((value, index) => {
      const lower = activityY(bases[index]);
      bases[index] += scale(value);
      return { value, upper: activityY(bases[index]), lower, left: edges[index], right: edges[index + 1] };
    });
    return { repository, points };
  });
  return { width, height, left, top, right, bottom, step, x, layers, baseline: centered ? activityY(max / 2) : bottom };
}

function appendBoundary(path, points, edge, geometry, start, end, reverse, smoothing) {
  const initial = reverse ? end : start;
  const finish = reverse ? start : end;
  const direction = reverse ? -1 : 1;
  const initialX = geometry.x(initial + Number(reverse));
  const firstSide = reverse ? 'right' : 'left';
  const lastSide = reverse ? 'left' : 'right';
  const initialY = smoothing ? points[initial][firstSide][edge] : points[initial][edge];
  path.push(`${reverse ? 'L' : 'M'}${initialX},${initialY}`);
  let previousX = initialX;
  let previousY = initialY;
  for (let index = initial; index !== finish + direction; index += direction) {
    const y = points[index][edge];
    const boundaryX = geometry.x(index + Number(!reverse));
    if (smoothing) {
      const x = geometry.x(index) + geometry.step / 2;
      const endY = points[index][lastSide][edge];
      const firstMidpoint = (x + previousX) / 2;
      const lastMidpoint = (x + boundaryX) / 2;
      path.push(`C${firstMidpoint},${previousY} ${firstMidpoint},${y} ${x},${y}`);
      path.push(`C${lastMidpoint},${y} ${lastMidpoint},${endY} ${boundaryX},${endY}`);
      previousX = boundaryX;
      previousY = endY;
    } else {
      path.push(`L${geometry.x(index + Number(reverse))},${y} L${boundaryX},${y}`);
    }
  }
}

function ribbonPath(points, geometry, startWeek, endWeek, smoothing) {
  const path = [];
  let start = null;
  for (let index = startWeek; index <= endWeek + 1; index++) {
    const active = index <= endWeek && points[index].value > 0;
    if (active && start === null) start = index;
    if (!active && start !== null) {
      appendBoundary(path, points, 'upper', geometry, start, index - 1, false, smoothing);
      appendBoundary(path, points, 'lower', geometry, start, index - 1, true, smoothing);
      path.push('Z');
      start = null;
    }
  }
  return path.join(' ');
}

function addAxes(svg, model, geometry, theme, settings) {
  const { x, top, bottom, left, right, baseline, step } = geometry;
  const { startWeek, endWeek, weeks } = model;
  let monthNumber = -1;
  let lastLabelX = -Infinity;
  for (let index = startWeek; index <= endWeek; index++) {
    const week = weeks[index];
    const month = Number(week.end.slice(5, 7)) - 1;
    if (week.status === 'future' || week.status === 'unknown') {
      svg.append(svgElement('rect', { x: x(index), y: top, width: step, height: bottom - top,
        fill: theme.future, opacity: week.status === 'future' ? .53 : .27 }));
    }
    if (month !== monthNumber || settings.weeklyGuides) {
      const start = new Date(`${week.start}T00:00:00Z`);
      const end = new Date(`${week.end}T00:00:00Z`);
      const duration = (end - start) / 86_400_000 + 1;
      const offset = start.getUTCMonth() === end.getUTCMonth() ? 0
        : (duration - end.getUTCDate()) / duration;
      const lineX = x(index) + (month !== monthNumber ? offset * step : 0);
      svg.append(svgElement('line', { x1: lineX, y1: top, x2: lineX, y2: bottom,
        stroke: theme.line, 'stroke-dasharray': month !== monthNumber ? '3 6' : '2 8' }));
      const minimumSpacing = settings.compact ? 52 : 68;
      if (month !== monthNumber && lineX - lastLabelX > minimumSpacing && lineX + 25 <= right) {
        svg.append(svgElement('text', { x: lineX, y: bottom + 32, fill: theme.axis,
          'font-size': settings.compact ? 20 : 15, 'font-weight': 550 }, months[month]));
        lastLabelX = lineX;
      }
      monthNumber = month;
    }
  }
  svg.append(svgElement('line', { x1: left, y1: baseline, x2: right, y2: baseline,
    stroke: theme.baseline, 'stroke-dasharray': '3 6' }));
}

function addLabel(group, repository, points, geometry, model, theme, placed, settings, measurement) {
  const fontSize = settings.compact ? 17 : 13;
  const textWidth = measurement
    ? measurement.measureText(repository.name).width
    : fontSize * [...graphemes.segment(repository.name)].length;
  const width = textWidth + 4;
  const halfWeeks = Math.max(0, Math.floor(width / geometry.step / 2 + .35));
  const options = [];
  for (let index = model.startWeek + halfWeeks; index <= model.endWeek - halfWeeks; index++) {
    const band = points.slice(index - halfWeeks, index + halfWeeks + 1);
    if (band.some(point => !point.value)) continue;
    const upper = Math.max(...band.map(point => point.upper));
    const lower = Math.min(...band.map(point => point.lower));
    if (lower - upper >= fontSize + 4) options.push({ index, upper, lower });
  }
  options.sort((a, b) => points[b.index].value - points[a.index].value || a.index - b.index);
  for (const { index, upper, lower } of options) {
    const x = geometry.x(index) + geometry.step / 2;
    const y = (upper + lower) / 2;
    if (placed.some(label => Math.abs(label.x - x) < (label.width + width) / 2 + 8
      && Math.abs(label.y - y) < fontSize + 4)) continue;
    const color = settings.theme === 'dark' ? '#fff' : theme.label;
    group.append(svgElement('text', { x, y, fill: color, 'font-size': fontSize,
      'font-weight': 680, 'text-anchor': 'middle', 'dominant-baseline': 'central',
      'paint-order': 'stroke', 'stroke-width': 3, 'stroke-linejoin': 'round',
      stroke: settings.theme === 'dark' ? '#1d283c' : '#f7f8fb', 'stroke-opacity': .72,
    }, repository.name));
    placed.push({ x, y, width });
    break;
  }
}

let chartCount = 0;

export function makeChart(svg, { onInspect = () => {} } = {}) {
  const clipId = `activity-window-${++chartCount}`;
  const measurement = document.createElement('canvas').getContext('2d');
  let model;
  let geometry;
  let clip;
  let cursor;
  let selectedWeek = null;
  let shownWeeks = 0;
  let highlighted = null;
  let groups = new Map();

  function hideInspection() {
    selectedWeek = null;
    if (cursor) cursor.setAttribute('visibility', 'hidden');
    onInspect(null);
  }

  function inspect(index, pointer) {
    if (!model || index < model.startWeek || index > model.endWeek || index >= shownWeeks) {
      hideInspection();
      return;
    }
    selectedWeek = index;
    const x = geometry.x(index) + geometry.step / 2;
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    cursor.setAttribute('visibility', 'visible');
    const position = new DOMPoint(x, geometry.top).matrixTransform(svg.getScreenCTM());
    const items = model.top[index].map(repository => ({ ...repository, count: repository.counts[index] }));
    onInspect({ week: model.weeks[index], index, items, visibleTotal: model.visible[index],
      total: model.observed[index], keyboard: !pointer, x: pointer?.clientX ?? position.x, y: pointer?.clientY ?? position.y });
  }

  svg.setAttribute('tabindex', '0');
  svg.setAttribute('role', 'group');
  svg.setAttribute('font-family', 'system-ui, sans-serif');
  svg.setAttribute('aria-description', 'Use left and right arrow keys to inspect each week.');
  function inspectPointer(event) {
    if (!geometry) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const index = model.startWeek + Math.floor((point.x - geometry.left) / geometry.step);
    if (point.y < geometry.top || point.y > geometry.bottom) hideInspection();
    else inspect(index, event);
  }
  svg.addEventListener('pointermove', inspectPointer);
  svg.addEventListener('pointerdown', inspectPointer);
  svg.addEventListener('pointerleave', hideInspection);
  svg.addEventListener('blur', hideInspection);
  svg.addEventListener('keydown', event => {
    if (!model) return;
    const last = Math.min(model.endWeek, Math.ceil(shownWeeks) - 1);
    if (event.key === 'Escape') hideInspection();
    else if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const index = selectedWeek ?? model.startWeek;
      const destinations = { ArrowLeft: index - 1, ArrowRight: index + Number(selectedWeek !== null), Home: model.startWeek, End: last };
      inspect(Math.min(last, Math.max(model.startWeek, destinations[event.key])));
    }
  });

  const chart = {
    get model() { return model; },

    update(dataset, settings = {}) {
      const options = { ...defaults, ...settings };
      const theme = themes[options.theme] ?? themes.light;
      model = prepareModel(dataset, options);
      geometry = defineGeometry(model, options);
      const { width, height, left, top, bottom } = geometry;
      svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
      svg.setAttribute('aria-label', `${dataset.username} GitHub activity by week, ${dataset.year}`);
      svg.replaceChildren();
      addAxes(svg, model, geometry, theme, options);

      const clipPath = svgElement('clipPath', { id: clipId });
      clip = svgElement('rect', { x: left, y: top, width: 0, height: bottom - top });
      clipPath.append(clip);
      const defs = svgElement('defs');
      defs.append(clipPath);
      const ribbons = svgElement('g', { 'clip-path': `url(#${clipId})` });
      svg.append(defs, ribbons);
      groups = new Map();
      const placed = [];
      const luminous = options.palette === 'nightfall' && options.theme === 'dark';
      if (measurement) measurement.font = `680 ${options.compact ? 17 : 13}px system-ui, sans-serif`;
      for (const { repository, points } of geometry.layers) {
        const path = ribbonPath(points, geometry, model.startWeek, model.endWeek, options.smoothing);
        if (!path) continue;
        const gradientId = `${clipId}-fill-${groups.size}`;
        const gradient = svgElement('linearGradient', { id: gradientId, x1: 0, x2: 0, y1: 0, y2: 1 });
        gradient.append(
          svgElement('stop', { offset: 0, 'stop-color': repository.color, 'stop-opacity': 1 }),
          svgElement('stop', { offset: 1, 'stop-color': repository.color, 'stop-opacity': luminous ? .4 : .72 }),
        );
        defs.append(gradient);
        const group = svgElement('g');
        group.append(svgElement('path', { d: path, fill: `url(#${gradientId})`,
          'fill-opacity': options.opacity, stroke: repository.color,
          'stroke-opacity': luminous ? .95 : .7, 'stroke-width': luminous ? 1.25 : .85 }));
        if (options.labels) addLabel(group, repository, points, geometry, model, theme, placed, options, measurement);
        groups.set(repository.id, group);
        ribbons.append(group);
      }
      cursor = svgElement('line', { y1: top, y2: bottom, stroke: theme.axis,
        'stroke-dasharray': '3 4', 'pointer-events': 'none', 'data-chart-interaction': '', visibility: 'hidden' });
      svg.append(cursor);
      hideInspection();
      chart.reveal(model.weeks.length);
      chart.highlight(highlighted);
      return model;
    },

    reveal(count) {
      if (!model) return;
      shownWeeks = count;
      const width = Math.max(0, Math.min(model.endWeek + 1, count) - model.startWeek) * geometry.step;
      clip.setAttribute('width', width);
      if (selectedWeek !== null && selectedWeek >= count) hideInspection();
    },

    highlight(repositoryId) {
      highlighted = repositoryId;
      for (const [id, group] of groups) group.setAttribute('opacity', repositoryId && id !== repositoryId ? .17 : 1);
    },
  };
  return chart;
}
