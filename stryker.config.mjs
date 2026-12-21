// SPDX-License-Identifier: GPL-3.0-or-later

const groups = {
  collector: {
    sources: ['web/collect.js', 'web/collect-worker.js'],
    command: 'node --test scripts/check_browser_collector.mjs scripts/check_collector_worker.mjs',
  },
  render: {
    sources: ['web/chart.js', 'web/export.js', 'web/insights.js', 'web/video.js'],
    command: 'node scripts/check_render_contracts.mjs',
  },
  app: {
    sources: ['web/app.js', 'web/live-source.js'],
    command: 'node scripts/check_app_contracts.mjs',
  },
};

const group = process.env.WRAPPED_MUTATION_GROUP;
if (!Object.hasOwn(groups, group)) throw new Error('Choose a supported mutation group.');
const { sources, command } = groups[group];

// The aggregate check combines all groups and counts only assertion failures as kills.
export default {
  mutate: sources,
  testRunner: 'command',
  commandRunner: { command },
  coverageAnalysis: 'off',
  concurrency: Number(process.env.WRAPPED_MUTATION_JOBS || 4),
  timeoutMS: 3000,
  timeoutFactor: 2,
  tempDirName: process.env.WRAPPED_MUTATION_SANDBOX,
  ignorePatterns: ['.local', 'docs', 'media'],
  reporters: ['progress', 'json'],
  jsonReporter: { fileName: process.env.WRAPPED_MUTATION_REPORT },
  thresholds: { high: 90, low: 80, break: 0 },
};
