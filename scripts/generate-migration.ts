import { execFileSync } from 'node:child_process';
import { copyFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Drizzle tracks schema diffs; Wrangler tracks which SQL files are installed.
// Only copy files generated in this invocation, never the existing-schema baseline.
const root = resolve(import.meta.dirname, '..');
const generated = resolve(root, 'drizzle');
const installed = resolve(root, 'migrations');
const before = new Set(readdirSync(generated));
execFileSync('bunx', ['drizzle-kit', 'generate', ...process.argv.slice(2)], {
  cwd: root,
  stdio: 'inherit',
});
let sequence = Math.max(
  0,
  ...readdirSync(installed).map((file) =>
    Number(file.match(/^(\d+)_/)?.[1] ?? 0),
  ),
);
for (const file of readdirSync(generated).sort()) {
  if (before.has(file) || !file.endsWith('.sql')) continue;
  const name = file.replace(/^\d+_/, '');
  const target = `${String(++sequence).padStart(4, '0')}_${name}`;
  copyFileSync(resolve(generated, file), resolve(installed, target), 1);
  console.log(`Staged Wrangler migration: migrations/${target}`);
}
