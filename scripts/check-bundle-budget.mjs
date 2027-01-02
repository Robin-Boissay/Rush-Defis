#!/usr/bin/env node
/**
 * Production PWA artifact & bundle budget checker for Rush-Defis.
 * Run after `npm run build`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');
const distDir = path.join(repoRoot, 'dist');
const assetsDir = path.join(distDir, 'assets');

const REQUIRED_PWA_FILES = [
  'manifest.webmanifest',
  'sw.js',
  'apple-touch-icon.png',
  'pwa-192x192.png',
  'pwa-512x512.png',
  'pwa-maskable-512x512.png',
];

const BUDGETS_KB = {
  mainEntryJs: 230,
  sessionPageJs: 190,
  mainCss: 85,
};

const errors = [];

if (!fs.existsSync(distDir) || !fs.existsSync(assetsDir)) {
  console.error('❌ Dossier dist/ introuvable. Lance `npm run build` avant `npm run check:bundle`.');
  process.exit(1);
}

for (const file of REQUIRED_PWA_FILES) {
  const target = path.join(distDir, file);
  if (!fs.existsSync(target) || fs.statSync(target).size === 0) {
    errors.push(`[pwa] Artefact requis manquant ou vide : dist/${file}`);
  }
}

const assetFiles = fs.readdirSync(assetsDir);

function findLargestMatching(regex) {
  let largest = null;
  for (const name of assetFiles) {
    if (!regex.test(name)) continue;
    const sizeKb = fs.statSync(path.join(assetsDir, name)).size / 1024;
    if (!largest || sizeKb > largest.sizeKb) {
      largest = { name, sizeKb };
    }
  }
  return largest;
}

const mainEntry = findLargestMatching(/^index-.*\.js$/);
if (mainEntry && mainEntry.sizeKb > BUDGETS_KB.mainEntryJs) {
  errors.push(
    `[bundle] Chunk principal ${mainEntry.name} (${mainEntry.sizeKb.toFixed(1)} kB) dépasse le budget (${BUDGETS_KB.mainEntryJs} kB).`,
  );
}

const sessionChunk = findLargestMatching(/^SessionPage-.*\.js$/);
if (sessionChunk && sessionChunk.sizeKb > BUDGETS_KB.sessionPageJs) {
  errors.push(
    `[bundle] Chunk ${sessionChunk.name} (${sessionChunk.sizeKb.toFixed(1)} kB) dépasse le budget (${BUDGETS_KB.sessionPageJs} kB).`,
  );
}

const cssChunk = findLargestMatching(/^index-.*\.css$/);
if (cssChunk && cssChunk.sizeKb > BUDGETS_KB.mainCss) {
  errors.push(
    `[bundle] Feuille CSS ${cssChunk.name} (${cssChunk.sizeKb.toFixed(1)} kB) dépasse le budget (${BUDGETS_KB.mainCss} kB).`,
  );
}

const rechartsChunk = findLargestMatching(/^recharts-.*\.js$/);
if (!rechartsChunk) {
  errors.push('[bundle] Chunk async recharts-*.js introuvable (vérifier le code-splitting).');
}

if (errors.length > 0) {
  console.error('❌ Vérification bundle/PWA échouée :\n');
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(
  `✓ Bundle & PWA OK (entry: ${mainEntry?.sizeKb.toFixed(1)} kB, SessionPage: ${sessionChunk?.sizeKb.toFixed(1)} kB, CSS: ${cssChunk?.sizeKb.toFixed(1)} kB, 6/6 artefacts PWA).`,
);
