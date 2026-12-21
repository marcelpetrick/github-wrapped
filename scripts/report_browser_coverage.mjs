// SPDX-License-Identifier: GPL-3.0-or-later
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [input, output, ...additional] = process.argv.slice(2);
const modulePath = process.env.WRAPPED_V8_MODULE;
const { default: convert } = await import(modulePath ? pathToFileURL(modulePath).href : 'v8-to-istanbul');
const mergePath = process.env.WRAPPED_V8_MERGE;
const { mergeProcessCovs } = await import(mergePath ? pathToFileURL(mergePath).href : '@bcoe/v8-coverage');
const web = new URL('../web/', import.meta.url);
const expected = (await readdir(web))
  .filter(name => name.endsWith('.js') && !['collect.js', 'collect-worker.js'].includes(name));
const data = (await Promise.all([input, ...additional].map(async path => JSON.parse(await readFile(path, 'utf8'))))).flat();
const modules = {};

function totals(counts) {
  return { covered: counts.filter(Boolean).length, total: counts.length };
}

for (const name of expected) {
  const relative = '/web/' + name;
  const entries = data.filter(entry => new URL(entry.url).pathname.endsWith(relative));
  if (!entries.length) throw new Error('No browser coverage collected for web/' + name);
  const source = await readFile(new URL(name, web), 'utf8');
  if (entries.some(entry => entry.source && entry.source !== source)) throw new Error('Coverage source mismatch for web/' + name);
  const merged = mergeProcessCovs(entries.map(entry => ({ result: [{ url: relative, scriptId: '0', functions: entry.functions }] })));
  const converter = convert('web/' + name, 0, { source });
  await converter.load();
  converter.applyCoverage(merged.result[0].functions);
  const coverage = Object.values(converter.toIstanbul())[0];
  modules[name] = {
    lines: totals(Object.values(coverage.s)),
    branches: totals(Object.values(coverage.b).flat()),
    uncoveredLines: Object.entries(coverage.s)
      .filter(([, hit]) => !hit).map(([id]) => coverage.statementMap[id].start.line),
    uncoveredBranches: Object.entries(coverage.b)
      .flatMap(([id, counts]) => coverage.branchMap[id].locations.filter((_, offset) => !counts[offset])),
  };
}
function sumMetrics(values) {
  return values.reduce((sum, metric) => ({
    covered: sum.covered + metric.covered,
    total: sum.total + metric.total,
  }), { covered: 0, total: 0 });
}

const overall = Object.fromEntries(['lines', 'branches'].map(kind => [kind,
  sumMetrics(Object.values(modules).map(module => module[kind])),
]));
await writeFile(join(output, 'browser.json'), JSON.stringify({ overall, modules }, null, 2) + '\n');

const lcov = await readFile(join(output, 'collector.lcov'), 'utf8');
function countLcov(field) {
  return [...lcov.matchAll(new RegExp('^' + field + ':(\\d+)$', 'gm'))]
    .reduce((sum, match) => sum + Number(match[1]), 0);
}
const collector = {
  lines: { covered: countLcov('LH'), total: countLcov('LF') },
  branches: { covered: countLcov('BRH'), total: countLcov('BRF') },
};
const { totals: python } = JSON.parse(await readFile(join(output, 'python.json'), 'utf8'));
const components = {
  browser: overall, collector,
  python: {
    lines: { covered: python.covered_lines, total: python.num_statements },
    branches: { covered: python.covered_branches, total: python.num_branches },
  },
};
const combined = Object.fromEntries(['lines', 'branches'].map(kind => [kind,
  sumMetrics(Object.values(components).map(component => component[kind])),
]));
if (Object.values(components).some(component => !component.lines.total || !component.branches.total)) {
  throw new Error('Missing production coverage for a component');
}
await writeFile(join(output, 'combined.json'), JSON.stringify({ combined, components }, null, 2) + '\n');
for (const [kind, label, floor] of [['lines', 'line coverage', 100], ['branches', 'branch coverage', 99]]) {
  const { covered, total } = combined[kind];
  const value = 100 * covered / total;
  const badge = { schemaVersion: 1, label, message: value.toFixed(2) + '%', color: value >= floor ? 'brightgreen' : 'red' };
  await writeFile(join(output, kind + '.json'), JSON.stringify(badge) + '\n');
}

function format({ covered, total }) {
  return (total ? (100 * covered / total).toFixed(2) : '100.00') + '% (' + covered + '/' + total + ')';
}
console.log('Browser V8 lines: ' + format(overall.lines) + ' · branches: ' + format(overall.branches));
console.log('Production lines: ' + format(combined.lines) + ' · branches: ' + format(combined.branches));
for (const [name, module] of Object.entries(modules)) {
  if (module.uncoveredLines.length) console.log('web/' + name + ' uncovered lines: ' + module.uncoveredLines.join(', '));
}
if (process.env.WRAPPED_STRICT_COVERAGE === '1' && (
  combined.lines.covered !== combined.lines.total || combined.branches.covered * 100 < combined.branches.total * 99
)) {
  process.exitCode = 1;
}
