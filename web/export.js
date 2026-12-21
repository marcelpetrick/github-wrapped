// SPDX-License-Identifier: GPL-3.0-or-later
import { makeChart } from './chart.js';

export const projectUrl = 'https://marcelpetrick.github.io/github-wrapped/';
const repositoryUrl = 'https://github.com/marcelpetrick/github-wrapped';
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

function fitText(context, value, width) {
  if (context.measureText(value).width <= width) return value;
  let result = '';
  for (const { segment } of graphemes.segment(value)) {
    if (context.measureText(result + segment + '…').width > width) break;
    result += segment;
  }
  return result + '…';
}

function svgImage(svg) {
  const xml = new XMLSerializer().serializeToString(svg);
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml;charset=utf-8' }));
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image).finally(() => URL.revokeObjectURL(url));
}

export function prepareExportFrame(dataset, settings, state, pixelRatio = 2) {
  const video = state.composition === 'video';
  const social = video || state.composition === 'social';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '1200');
  svg.setAttribute('height', '450');
  const chart = makeChart(svg);
  chart.update(dataset, { ...settings, compact: false });
  chart.highlight(state.highlighted);
  svg.querySelector('[data-chart-interaction]')?.remove();

  const width = 1200;
  const height = video ? 675 : (social ? 627 : 530);
  // Leave room for players that center-crop a 16:9 video to fit their window.
  const inset = video ? 120 : 44;
  const contentWidth = width - 2 * inset;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * pixelRatio / 2) * 2;
  canvas.height = Math.ceil(height * pixelRatio / 2) * 2;
  const backdrop = document.createElement('canvas');
  backdrop.width = canvas.width;
  backdrop.height = canvas.height;
  const context = backdrop.getContext('2d');
  const colors = getComputedStyle(document.body);
  const text = colors.getPropertyValue('--text').trim();
  const muted = colors.getPropertyValue('--muted').trim();
  const accent = colors.getPropertyValue('--accent').trim();
  context.scale(pixelRatio, pixelRatio);
  context.fillStyle = colors.getPropertyValue('--chart-background').trim() || colors.getPropertyValue('--bg').trim();
  context.fillRect(0, 0, canvas.width / pixelRatio, canvas.height / pixelRatio);
  const glow = colors.getPropertyValue('--chart-glow').trim();
  if (glow) {
    const lighting = context.createRadialGradient(width * .42, 0, 0, width * .42, 0, width * .64);
    lighting.addColorStop(0, glow);
    lighting.addColorStop(1, 'transparent');
    context.fillStyle = lighting;
    context.fillRect(0, 0, width, height);
  }

  const top = video ? 133 : (social ? 116 : 35);
  const plotWidth = video ? contentWidth : (social ? 1060 : 1140);
  const plotLeft = (width - plotWidth) / 2;
  context.fillStyle = text;
  if (social) {
    context.font = '44px Georgia, serif';
    context.fillText(fitText(context, '@' + dataset.username + ' · ' + dataset.year, contentWidth), inset, video ? 94 : 80);
    context.font = '15px system-ui, sans-serif';
    context.fillStyle = accent;
    context.fillText('GITHUB WRAPPED', inset + 2, video ? 51 : 37);
    context.fillStyle = text;
    context.font = '600 19px system-ui, sans-serif';
    const commitLabel = dataset.kind === 'mock' ? ' illustrative commits' : ' public commits collected';
    const stats = state.stats.commits + commitLabel + '   ·   ' + state.stats.repos + ' active repositories   ·   ' + state.stats.weeks + ' active weeks';
    const statsText = video ? fitText(context, stats, contentWidth) : stats;
    context.fillText(statsText, inset, video ? 567 : 550);
    if (state.stats.profileContributions) {
      context.font = '15px system-ui, sans-serif';
      context.fillStyle = muted;
      context.fillText(state.stats.profileContributions + ' GitHub profile contributions', inset, video ? 594 : 574);
    }
  } else {
    context.font = '600 16px system-ui, sans-serif';
    context.fillText(fitText(context, 'GitHub Wrapped · @' + dataset.username + ' · ' + dataset.year, 1112), 44, 28);
  }
  context.font = '14px system-ui, sans-serif';
  context.fillStyle = muted;
  const scope = dataset.kind === 'mock' ? 'Illustrative data' : dataset.coverage.status === 'complete' ? 'Public snapshot' : 'Partial public snapshot';
  const scale = { linear: 'Linear', sqrt: 'Square root', log: 'Logarithmic' }[settings.scale];
  const projectFilter = video && settings.minCommits > 1 ? ' · Repos with ≥' + settings.minCommits + ' commits' : '';
  const url = video ? repositoryUrl : projectUrl;
  const details = scope + ' · ' + scale + ' scale' + projectFilter;
  const detailsText = video ? fitText(context, details, contentWidth - context.measureText(url).width - 24) : details;
  const footer = height - (video ? 45 : 33);
  context.fillText(detailsText, inset, footer);
  context.textAlign = 'right';
  context.fillText(url, width - inset, footer);

  const output = canvas.getContext('2d');
  output.scale(pixelRatio, pixelRatio);
  let lastReveal;
  let activity;
  return {
    canvas,
    startWeek: chart.model.startWeek,
    endWeek: chart.model.endWeek,
    async draw(revealed) {
      if (revealed !== lastReveal || !activity) {
        chart.reveal(revealed);
        activity = await svgImage(svg);
        lastReveal = revealed;
      }
      output.drawImage(backdrop, 0, 0, canvas.width / pixelRatio, canvas.height / pixelRatio);
      output.drawImage(activity, plotLeft, top, plotWidth, plotWidth * 450 / 1200);
      if (video) {
        const progress = Math.min(1, Math.max(0, (revealed - chart.model.startWeek)
          / (chart.model.endWeek - chart.model.startWeek + 1)));
        const trackY = 523;
        const left = plotLeft + 8;
        const trackWidth = plotWidth - 16;
        output.fillStyle = muted;
        output.globalAlpha = .25;
        output.fillRect(left, trackY, trackWidth, 3);
        output.globalAlpha = 1;
        output.fillStyle = accent;
        output.fillRect(left, trackY, trackWidth * progress, 3);
        output.beginPath();
        output.arc(left + trackWidth * progress, trackY + 1.5, 5, 0, Math.PI * 2);
        output.fill();
      }
    },
  };
}

export async function createPng(dataset, settings, state) {
  const frame = prepareExportFrame(dataset, settings, state);
  await frame.draw(state.revealed);
  return new Promise((resolve, reject) => {
    frame.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode the PNG.')), 'image/png');
  });
}
