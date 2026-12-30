---
name: data-parity
description: >-
  Use when adding or modifying domain types, session/challenge/friendship operations,
  Demo Mode persistence, or Supabase tables/RLS in Rush-Defis to keep Demo Mode and
  Supabase strictly in sync.
---

# Parité Mode Démo / Supabase (RushDéfis)

Toute évolution de données dans RushDéfis doit préserver le fonctionnement immédiat sans `.env` (Mode Démo) **et** en production (Supabase).

## Procédure

1. **Types partagés (`src/types.ts`)**
   - Définir ou mettre à jour les interfaces (`Session`, `Challenge`, `ProgressLog`, inputs, etc.) en utilisant des champs `snake_case` alignés sur PostgreSQL pour les entités persistées.
2. **Façade unique (`src/services/dataService.ts`)**
   - Toute opération passe par `dataService` (jamais d’import direct de `supabase` dans `src/pages/` ou `src/components/`).
   - Implémenter systématiquement **les deux branches** dans chaque méthode :
     - `if (!isSupabaseConfigured || !supabase)` → lecture/écriture via `loadDemoDb()` / `saveDemoDb()` dans `src/services/demoStore.ts`.
     - Branche Supabase → requêtes typées avec gestion explicite de `error` et résolution d’URLs signées via `resolvePhotoUrls` si des photos sont concernées.
3. **Mode Démo (`src/services/demoStore.ts`)**
   - Mettre à jour `DemoDatabase` et les données d’amorçage (`buildInitialDemoDb`) si de nouveaux champs requis apparaissent.
   - Gérer les anciens états `localStorage` proprement (valeurs par défaut ou incrément de `STORAGE_KEY` uniquement en cas de rupture).
4. **Schéma SQL (`supabase/schema.sql`)**
   - Mettre à jour les tables, contraintes `check`, index et politiques RLS de façon idempotente (`create table if not exists`, `create or replace function`, `drop policy if exists`).
   - Vérifier que les nouvelles colonnes ou tables sont bien couvertes par les policies RLS existantes.
5. **Moteur de calcul & tests (`src/lib/stats.ts`, `src/lib/stats.test.ts`)**
   - Si le changement impacte scores, chronos, créneaux photo, classements ou badges, mettre à jour les fonctions pures dans `src/lib/stats.ts` (en ignorant toujours `deleted_at !== null`) et ajouter un test Vitest dédié.
6. **Validation**
   - Exécuter `npm run check && npm run build`.
   - Vérifier que l’app démarre sans `.env` et que la nouvelle fonctionnalité marche en Mode Démo.
