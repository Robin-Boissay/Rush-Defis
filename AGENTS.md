# RushDéfis — Agent Guidelines

PWA mobile-first de défis chronométrés entre amis (React 19, TypeScript 5.7 strict, Vite 6, Tailwind CSS v4, TanStack Query, Vitest, Playwright E2E, Supabase avec fallback Mode Démo local).

## Commandes essentielles

- `npm run dev` — serveur de développement Vite (port `5173`, démarre en Mode Démo sans `.env`)
- `npm run check` — vérification rapide complète (`typecheck` + `lint --max-warnings=0` + `check:arch` + `test`)
- `npm run check:arch` — vérifie le cliquet de taille de fichiers, le DAG `src/lib/stats/*` et la parité `schema.sql` / `migrations/`
- `npm run build` — `tsc -b && vite build` (génère PWA `manifest.webmanifest` + SW custom `dist/sw.js` via `injectManifest`)
- `npm run check:bundle` — vérifie les 6 artefacts PWA et les budgets de taille des chunks dans `dist/`
- `npm run test:e2e` — 5 parcours critiques mobiles (`390×844`) Playwright contre le build preview en Mode Démo
- `npm run format` / `npm run format:check` — Prettier

## Architecture du dépôt

- `src/types.ts` — contrats TypeScript partagés (`Session`, `SessionSummary`, `Challenge`, `ProgressLog`, `FriendsLeagueData`, etc.)
- `src/services/dataService.ts` — façade unique d’accès aux données déléguant au repository actif (`src/services/repositories/{types,helpers,demoRepository,supabaseRepository}.ts`)
- `src/services/demoStore.ts` — base locale `localStorage` pré-remplie pour le Mode Démo
- `src/lib/queryClient.ts` — `QueryClient` partagé, `queryKeys` et flusher de la file hors-ligne (`src/lib/offlineQueue.ts`)
- `src/lib/stats/` (`clock.ts`, `standings.ts`, `pace.ts`, `career.ts`, ré-exportés par `src/lib/stats.ts`) — moteur pur de calculs en DAG strict (zéro cycle)
- `src/lib/` — modules purs testés (`leagues.ts`, `presence.ts`, `theme.ts`, `qrParse.ts`, `pushNotifications.ts`, `telemetry.ts`, `exercises.ts`, `shareCard.ts`, `alerts.ts`, etc.)
- `src/hooks/useSessionController.ts` — état live, Optimistic UI, file offline, présence et Realtime de `SessionPage`
- `src/context/AuthContext.tsx` & `src/context/PwaContext.tsx` — session utilisateur (Démo, Invité anonyme, Google OAuth) et installation PWA
- `src/sw.ts` — Service Worker custom Workbox (`injectManifest`) + notifications Web Push (`push` / `notificationclick`)
- `src/pages/` & `src/components/` — vues React Router et composants UI
- `supabase/schema.sql`, `supabase/migrations/` & `supabase/functions/send-push/` — schéma SQL complet, migrations incrémentales idempotentes et Edge Function Web Push
- `e2e/critical-flows.spec.ts` — suite E2E Playwright mobile-first

## Invariants anti-dette (vérifiés mécaniquement)

1. **Parité Mode Démo / Supabase & façade unique** : toute opération passe par `dataService.ts` et est implémentée dans `demoRepository.ts` **et** `supabaseRepository.ts`. ESLint interdit tout import direct de `supabase` ou `repositories/*` dans `pages/`, `components/` et `hooks/`.
2. **Budget de taille & modularité** : tout nouveau fichier source non-test sous `src/` doit rester ≤ **550 lignes** (`npm run check:arch`). Les fichiers existants plus gros sont sous **cliquet (ratchet)** : ne pas les faire grossir — extraire un hook, un module pur ou un sous-composant dédié (et baisser le plafond quand on les découpe).
3. **Migrations SQL synchronisées** : toute modification de schéma, RLS, bucket ou RPC doit mettre à jour `supabase/schema.sql` **et** ajouter une migration idempotente datée dans `supabase/migrations/` (vérifié par `npm run check:arch`).
4. **Moteur pur, soft-delete & perfs** : garder la logique de calcul dans `src/lib/` (tests Vitest obligatoires, toujours ignorer `deleted_at !== null`). Garder `recharts` isolé dans les composants lazy-loadés (`SessionRecapCharts`, `SessionComparator`) — vérifié par ESLint et `check:bundle`.
5. **UI en français, mobile-first & double thème** : utiliser les tokens sémantiques de `src/index.css` (`canvas`, `surface`, `ink`, `hairline`, `sage`, `copper`, `coral`, `steel`) compatibles **Nocturne Ardoise** et **Plein Soleil** (`html.light`), sans débordement horizontal à `390px`.
6. **TypeScript strict, zéro warning & vérifications** : zéro `any` non justifié, `eslint --max-warnings=0`. Exécuter `npm run check` avant toute conclusion, et `npm run build && npm run check:bundle && npm run test:e2e` dès qu’on touche aux routes, types globaux, UI critique, assets ou config Vite/PWA.
7. **Sécurité & Git** : ne jamais lire/écrire/commiter de secrets dans `.env*`. Travailler sur une branche dédiée et ouvrir une PR (jamais de force-push ni de push direct sur `main`).

## Skills projet disponibles

Consulter les skills dans `.agents/skills/` dès que la tâche correspond :
- `data-parity` — modifier les types, `repositories/`, `dataService.ts`, `queryKeys`, `demoStore.ts` ou `supabase/migrations/`
- `verify-pwa-ui` — vérifier visuellement les écrans (Nocturne & Plein Soleil), le budget PWA et la suite Playwright E2E
