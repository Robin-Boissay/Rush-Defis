#!/usr/bin/env node
/**
 * PreToolUse safety guard for Rush-Defis.
 * Blocks accidental writes to secret .env files and destructive git commands.
 */
import fs from 'node:fs';
import path from 'node:path';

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

function isProtectedEnvFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const base = path.basename(filePath);
  if (base === '.env.example' || base === '.env.sample' || base === '.env.template') {
    return false;
  }
  return base === '.env' || base.startsWith('.env.');
}

function checkCommand(commandLine) {
  if (!commandLine || typeof commandLine !== 'string') return null;

  // Block force pushes
  if (/\bgit\s+push\b[^\n]*(\s--force\b|\s--force-with-lease\b|\s-f\b)/i.test(commandLine)) {
    return 'Blocked force-push (`git push --force`). Push safely to a feature branch instead.';
  }

  // Block direct pushes to main or master
  if (/\bgit\s+push\b[^\n]*\b(origin\s+)?(HEAD:)?(main|master)\b/i.test(commandLine)) {
    return 'Blocked direct push to `main`/`master`. Push to a feature branch and open a pull request.';
  }

  // Block destructive root/home deletions
  if (/\brm\s+-[^\s]*r[^\s]*f[^\s]*\s+(\/(\s|$)|~(\/|\s|$)|\$HOME(\/|\s|$))/.test(commandLine)) {
    return 'Blocked destructive recursive delete targeting `/` or home directory.';
  }

  return null;
}

const raw = readStdin().trim();
if (!raw) {
  respond({ decision: 'allow' });
  process.exit(0);
}

let input;
try {
  input = JSON.parse(raw);
} catch {
  respond({ decision: 'allow' });
  process.exit(0);
}

const toolName = input?.toolCall?.name ?? '';
const args = input?.toolCall?.args ?? {};

if (toolName === 'write_to_file' || toolName === 'replace_file_content') {
  const targetFile = args.TargetFile ?? args.targetFile ?? '';
  if (isProtectedEnvFile(targetFile)) {
    respond({
      decision: 'deny',
      reason: `Blocked modification of secret environment file (${path.basename(targetFile)}). Configure secrets out-of-band instead.`,
    });
    process.exit(0);
  }
}

if (toolName === 'run_command') {
  const commandLine = args.CommandLine ?? args.commandLine ?? '';
  const denial = checkCommand(commandLine);
  if (denial) {
    respond({ decision: 'deny', reason: denial });
    process.exit(0);
  }
}

respond({ decision: 'allow' });
