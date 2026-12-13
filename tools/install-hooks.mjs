// Installs a git pre-commit hook that refreshes data/version.json and src/core/build.js on every commit.
import { writeFileSync, chmodSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const hooks = join(root, '.git', 'hooks');
if (!existsSync(hooks)) { console.error('No .git/hooks folder: is this a git checkout?'); process.exit(1); }
const hook = join(hooks, 'pre-commit');
writeFileSync(hook, '#!/bin/sh\nnode tools/stamp-version.mjs >/dev/null && git add data/version.json src/core/build.js\n');
chmodSync(hook, 0o755);
console.log('Installed', hook);
