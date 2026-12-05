// Cheap, dependency-free policy check for this repository's literal runner labels.
// This check guards reviewed changes; it is not a pre-scheduling GitHub billing control.
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const directory = fileURLToPath(new URL('../.github/workflows/', import.meta.url));
const allowed = /^sengi-basic-(?:2|4|8)-ubuntu-2404$/;
let jobs = 0;
const errors = [];
for (const name of readdirSync(directory).filter(name => /\.ya?ml$/i.test(name))) {
  const contents = readFileSync(join(directory, name), 'utf8');
  for (const [index, line] of contents.split(/\r?\n/).entries()) {
    const match = /^\s*runs-on\s*:\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    jobs++;
    const label = match[1].replace(/\s+#.*$/, '').trim().replace(/^(['"])(.*)\1$/, '$2');
    if (!allowed.test(label)) errors.push(name + ':' + (index + 1) + ': use one literal Sengi Basic label, not ' + label);
  }
}
if (!jobs) errors.push('No runner declarations found; inspect workflow syntax.');
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Verified ' + jobs + ' runner declarations: Sengi Basic only.');
}
