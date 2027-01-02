#!/usr/bin/env node
/**
 * Stop quality gate for Rush-Defis.
 * When source or build config files changed, runs `npm run check` (typecheck + lint + test)
 * and asks the agent to fix failures before finishing.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..');

const WATCHED_PATTERN =
  /^(src\/|supabase\/|e2e\/|scripts\/|public\/|index\.html$|vite\.config\.ts$|vitest\.config\.ts$|playwright\.config\.ts$|tsconfig.*\.json$|eslint\.config\.js$|package\.json$)/;

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function respond(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function hasWatchedChanges() {
  const status = spawnSync('git', ['status', '--porcelain'], {
    cwd: repoRoot,
    encoding: 'utf8',
    timeout: 5000,
  });
  if (status.status !== 0 || !status.stdout) return false;

  const lines = status.stdout.split('\n').filter(Boolean);
  for (const line of lines) {
    const filePath = line.slice(3).trim().replace(/^.* -> /, '');
    if (WATCHED_PATTERN.test(filePath)) {
      return true;
    }
  }
  return false;
}

const raw = readStdin().trim();
let input = {};
if (raw) {
  try {
    input = JSON.parse(raw);
  } catch {
    respond({ decision: 'stop' });
    process.exit(0);
  }
}

// Guard against infinite loops and non-normal terminations
if (
  input.continuationActive === true ||
  input.fullyIdle === false ||
  (input.terminationReason && input.terminationReason !== 'NO_TOOL_CALL')
) {
  respond({ decision: 'stop' });
  process.exit(0);
}

// Skip when dependencies aren't installed yet or no code/config files changed
if (!fs.existsSync(path.join(repoRoot, 'node_modules')) || !hasWatchedChanges()) {
  respond({ decision: 'stop' });
  process.exit(0);
}

const check = spawnSync('npm', ['run', 'check'], {
  cwd: repoRoot,
  encoding: 'utf8',
  timeout: 40000,
});

if (check.status === 0) {
  respond({ decision: 'stop' });
  process.exit(0);
}

const combined = `${check.stdout ?? ''}\n${check.stderr ?? ''}`.trim();
const tail = combined.split('\n').slice(-40).join('\n');

respond({
  decision: 'continue',
  reason: `Quality gate failed (\`npm run check\`). Fix the issues below before finishing:\n\n${tail}`,
});
