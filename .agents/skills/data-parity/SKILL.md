---
name: data-parity
description: >-
  Use when adding or modifying domain types, session/challenge/friendship/league operations,
  Demo Mode persistence, TanStack Query keys, or Supabase tables/RLS/migrations in Rush-Defis
  to keep Demo Mode and Supabase strictly in sync.
---

# Parité Mode Démo / Supabase (RushDéfis)

Toute évolution de données dans RushDéfis doit préserver le fonctionnement immédiat sans `.env` (Mode Démo) **et** en production (Supabase), tout en respectant les frontières d’architecture vérifiées par ESLint et `npm run check:arch`.

## Procédure

1. **Types partagés (`src/types.ts`)**
   - Définir ou mettre à jour les interfaces (`Session`, `SessionSummary`, `Challenge`, `ProgressLog`, `FriendsLeagueData`, etc.) avec des champs `snake_case` alignés sur PostgreSQL pour les entités persistées.
2. **Contrat Repository & Façade (`src/services/`)**
   - Ajouter la signature dans `src/services/repositories/types.ts` (`DataRepository`).
   - Implémenter systématiquement **les deux repositories** :
     - `src/services/repositories/demoRepository.ts` → lecture/écriture via `loadDemoDb()` / `saveDemoDb()` (`src/services/demoStore.ts`).
     - `src/services/repositories/supabaseRepository.ts` → requêtes typées avec gestion explicite de `error` et résolution d’URLs signées via `resolvePhotoUrls` (TTL 24h) si des photos sont concernées.
   - Exposer la méthode sur la façade `src/services/dataService.ts` (jamais d’import direct de `supabase` ou `repositories/*` dans `pages/`, `components/` ou `hooks/` — interdit par ESLint).
   - Partager la logique de normalisation/transformation dans `src/services/repositories/helpers.ts`.
3. **Cache TanStack Query (`src/lib/queryClient.ts`)**
   - Réutiliser ou ajouter la clé correspondante dans `queryKeys` et invalider proprement les caches impactés après chaque mutation (et préserver l’Optimistic UI / file hors-ligne dans `useSessionController.ts` si la mutation a lieu pendant une session active).
4. **Mode Démo (`src/services/demoStore.ts`)**
   - Mettre à jour `DemoDatabase` et `buildInitialDemoDb` si de nouveaux champs requis apparaissent, en gérant les états `localStorage` existants avec des valeurs par défaut sûres.
5. **SQL versionné (`supabase/migrations/` + `supabase/schema.sql`)**
   - Créer une migration incrémentale idempotente datée dans `supabase/migrations/<YYYYMMDDHHMMSS>_<slug>.sql` (`create table if not exists`, `create or replace function`, `drop policy if exists`, `drop trigger if exists`, `grant ... to authenticated`).
   - Synchroniser **aussi** `supabase/schema.sql` (vérifié automatiquement par `npm run check:arch`).
   - Vérifier les policies RLS (principe du moindre privilège + triggers anti-falsification si `UPDATE` partiel).
6. **Moteur pur & tests (`src/lib/stats/*`, `src/lib/leagues.ts`, `*.test.ts`)**
   - Garder toute logique de calcul pure dans `src/lib/` (en respectant le DAG `clock → standings → pace → career` et en ignorant toujours `deleted_at !== null`) et ajouter des tests Vitest dédiés.
7. **Validation**
   - Exécuter `npm run check && npm run build && npm run check:bundle`.
   - Vérifier que l’app démarre sans `.env` et que la fonctionnalité marche en Mode Démo.
