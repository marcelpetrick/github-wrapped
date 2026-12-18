// SPDX-License-Identifier: GPL-3.0-or-later
import { makeChart } from './chart.js';

export const projectUrl = 'https://marcelpetrick.github.io/github-wrapped/';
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

export async function createPng(dataset, settings, state) {
  const social = state.composition === 'social';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '1200');
  svg.setAttribute('height', '450');
  const chart = makeChart(svg);
  chart.update(dataset, { ...settings, compact: false });
  chart.reveal(state.revealed);
  chart.highlight(state.highlighted);
  svg.querySelector('[data-chart-interaction]')?.remove();

  const width = 1200;
  const height = social ? 627 : 530;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const context = canvas.getContext('2d');
  const colors = getComputedStyle(document.body);
  const text = colors.getPropertyValue('--text').trim();
  const muted = colors.getPropertyValue('--muted').trim();
  context.scale(2, 2);
  context.fillStyle = colors.getPropertyValue('--chart-background').trim() || colors.getPropertyValue('--bg').trim();
  context.fillRect(0, 0, width, height);
  const glow = colors.getPropertyValue('--chart-glow').trim();
  if (glow) {
    const lighting = context.createRadialGradient(width * .42, 0, 0, width * .42, 0, width * .64);
    lighting.addColorStop(0, glow);
    lighting.addColorStop(1, 'transparent');
    context.fillStyle = lighting;
    context.fillRect(0, 0, width, height);
  }

  const activity = await svgImage(svg);
  const top = social ? 116 : 35;
  const plotWidth = social ? 1060 : 1140;
  context.drawImage(activity, (width - plotWidth) / 2, top, plotWidth, plotWidth * 450 / 1200);
  context.fillStyle = text;
  if (social) {
    context.font = '44px Georgia, serif';
    context.fillText(fitText(context, '@' + dataset.username + ' · ' + dataset.year, 1112), 44, 80);
    context.font = '15px system-ui, sans-serif';
    context.fillStyle = colors.getPropertyValue('--accent').trim();
    context.fillText('GITHUB WRAPPED', 46, 37);
    context.fillStyle = text;
    context.font = '600 19px system-ui, sans-serif';
    context.fillText(state.stats.commits + ' recorded commits   ·   ' + state.stats.repos + ' active repositories   ·   ' + state.stats.weeks + ' active weeks', 44, 550);
  } else {
    context.font = '600 16px system-ui, sans-serif';
    context.fillText(fitText(context, 'GitHub Wrapped · @' + dataset.username + ' · ' + dataset.year, 1112), 44, 28);
  }
  context.font = '14px system-ui, sans-serif';
  context.fillStyle = muted;
  const scope = dataset.kind === 'mock' ? 'Illustrative data' : dataset.coverage.status === 'complete' ? 'Public snapshot' : 'Partial public snapshot';
  const scale = { linear: 'Linear', sqrt: 'Square root', log: 'Logarithmic' }[settings.scale];
  context.fillText(scope + ' · ' + scale + ' scale', 44, height - 33);
  context.textAlign = 'right';
  context.fillText(projectUrl, width - 44, height - 33);

  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode the PNG.')), 'image/png');
  });
}
