#!/usr/bin/env node
/**
 * Deterministic anti-debt architecture checker for Rush-Defis.
 *
 * Enforces:
 * 1. File size cap (550 lines max for all new/standard non-test src files)
 *    + strict ratchet ceilings on existing larger files so none can grow further.
 * 2. Layered DAG inside src/lib/stats/* (zero circular dependencies).
 * 3. SQL migration <-> supabase/schema.sql parity when SQL files are modified locally.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

const DEFAULT_MAX_LINES = 550;

/**
 * Legacy ratchet ceilings (exact current line counts).
 * These files cannot grow by even 1 line; lower or remove an entry whenever you refactor one!
 */
const LEGACY_LINE_LIMITS = {
  'src/services/demoStore.ts': 553,
  'src/pages/HomePage.tsx': 572,
  'src/pages/FriendsPage.tsx': 573,
  'src/components/SessionHeader.tsx': 585,
  'src/components/FeaturedHighlightsSection.tsx': 621,
  'src/components/QrScannerModal.tsx': 647,
  'src/components/ProfileStatsSection.tsx': 664,
  'src/components/ShareCardButton.tsx': 682,
  'src/pages/FriendProfilePage.tsx': 687,
  'src/lib/stats/standings.ts': 689,
  'src/components/ChallengeFormModal.tsx': 728,
  'src/pages/SessionPage.tsx': 741,
  'src/lib/profileHighlights.ts': 810,
  'src/services/repositories/demoRepository.ts': 828,
  'src/components/ProfileSettingsSection.tsx': 868,
  'src/components/ChallengeCard.tsx': 943,
  'src/lib/exercises.ts': 1101,
  'src/services/repositories/supabaseRepository.ts': 1325,
  'src/hooks/useSessionController.ts': 1396,
  'src/lib/shareCard.ts': 1396,
  'src/pages/CreateSessionPage.tsx': 1747,
};

const STATS_DAG_FORBIDDEN = {
  'src/lib/stats/clock.ts': ['./standings', './pace', './career', './index'],
  'src/lib/stats/standings.ts': ['./pace', './career', './index'],
  'src/lib/stats/pace.ts': ['./career', './index'],
  'src/lib/stats/career.ts': ['./index'],
};

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

function countLines(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  if (!content) return 0;
  return content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
}

const errors = [];
const tips = [];

// 1. File size cap + legacy ratchet
const srcDir = path.join(repoRoot, 'src');
for (const absPath of walkFiles(srcDir)) {
  const relPath = path.relative(repoRoot, absPath).replace(/\\/g, '/');
  if (!/\.(ts|tsx)$/.test(relPath) || /\.test\.(ts|tsx)$/.test(relPath)) {
    continue;
  }

  const lines = countLines(absPath);
  const maxAllowed = LEGACY_LINE_LIMITS[relPath] ?? DEFAULT_MAX_LINES;

  if (lines > maxAllowed) {
    if (relPath in LEGACY_LINE_LIMITS) {
      errors.push(
        `[ratchet] ${relPath} atteint ${lines} lignes (plafond hérité : ${maxAllowed}). Extrais un hook, un utilitaire ou un sous-composant au lieu d'alourdir ce fichier.`,
      );
    } else {
      errors.push(
        `[taille] ${relPath} atteint ${lines} lignes (limite : ${DEFAULT_MAX_LINES}). Découpe la logique en modules/composants plus petits.`,
      );
    }
  } else if (relPath in LEGACY_LINE_LIMITS && lines <= DEFAULT_MAX_LINES) {
    tips.push(
      `[ratchet] ${relPath} est descendu à ${lines} lignes (≤ ${DEFAULT_MAX_LINES}) : tu peux retirer son exception de LEGACY_LINE_LIMITS !`,
    );
  }
}

// 2. Layered DAG inside src/lib/stats/*
for (const [relPath, forbiddenTargets] of Object.entries(STATS_DAG_FORBIDDEN)) {
  const absPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(absPath)) continue;
  const content = fs.readFileSync(absPath, 'utf8');
  for (const target of forbiddenTargets) {
    const importRegex = new RegExp(
      `from\\s+['"]${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`,
    );
    if (importRegex.test(content)) {
      errors.push(
        `[stats-dag] ${relPath} importe ${target} (dépendance circulaire ou violation de couche interdite).`,
      );
    }
  }
}

// 3. SQL schema <-> migrations parity check on local working tree changes
const gitStatus = spawnSync('git', ['status', '--porcelain'], {
  cwd: repoRoot,
  encoding: 'utf8',
  timeout: 5000,
});

if (gitStatus.status === 0 && gitStatus.stdout.trim()) {
  const changedFiles = gitStatus.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).trim().replace(/^.* -> /, ''));

  const touchedSchema = changedFiles.includes('supabase/schema.sql');
  const touchedMigration = changedFiles.some((f) => /^supabase\/migrations\/.+\.sql$/.test(f));

  if (touchedSchema && !touchedMigration) {
    errors.push(
      `[sql-parity] supabase/schema.sql a été modifié sans ajouter/mettre à jour une migration versionnée dans supabase/migrations/.`,
    );
  } else if (touchedMigration && !touchedSchema) {
    errors.push(
      `[sql-parity] Une migration dans supabase/migrations/ a été modifiée sans synchroniser supabase/schema.sql.`,
    );
  }
}

if (tips.length > 0) {
  console.log(tips.join('\n'));
}

if (errors.length > 0) {
  console.error('❌ Vérification architecture échouée :\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log('✓ Architecture OK (ratchet taille fichiers, DAG stats, parité SQL).');
