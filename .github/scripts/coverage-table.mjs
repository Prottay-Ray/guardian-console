// Writes the lines and branches that the unit tests reach as a table, from the report of `pnpm test:coverage`.
import { readFileSync } from 'node:fs';
import { relative, sep } from 'node:path';

const files = JSON.parse(readFileSync('coverage/coverage-summary.json', 'utf8'));
const groups = new Map([['Everything', []]]);

for (const [path, summary] of Object.entries(files)) {
  if (path === 'total') continue;
  const [, area, feature] = relative(process.cwd(), path).split(sep);
  const group = area === 'features' ? feature : `src/${area}`;
  groups.set(group, [...(groups.get(group) ?? []), summary]);
  groups.get('Everything').push(summary);
}

function share(summaries, kind) {
  const covered = summaries.reduce((sum, file) => sum + file[kind].covered, 0);
  const total = summaries.reduce((sum, file) => sum + file[kind].total, 0);
  return total === 0 ? '–' : `${((100 * covered) / total).toFixed(1)} %`;
}

const [everything, ...others] = groups;
others.sort(([one], [other]) => one.localeCompare(other));
console.log('| Part | Lines | Branches |\n| :-- | --: | --: |');
for (const [name, summaries] of [everything, ...others]) {
  console.log(`| ${name} | ${share(summaries, 'lines')} | ${share(summaries, 'branches')} |`);
}
