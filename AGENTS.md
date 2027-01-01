# RushDéfis — Agent Guidelines

PWA mobile-first de défis chronométrés entre amis (React 19, TypeScript 5.7 strict, Vite 6, Tailwind CSS v4, Vitest, Supabase avec fallback Mode Démo local).

## Commandes essentielles

- `npm run dev` — serveur de développement Vite (port `5173`, démarre en Mode Démo sans `.env`)
- `npm run check` — vérification rapide complète (`typecheck` + `lint` + `test`)
- `npm run typecheck` — `tsc -b --noEmit`
- `npm run lint` — `eslint .`
- `npm run test` — `vitest run`
- `npm run build` — `tsc -b && vite build` (inclut la génération PWA `manifest.webmanifest` + `sw.js`)
- `npm run format` / `npm run format:check` — Prettier

## Architecture du dépôt

- `src/types.ts` — contrats TypeScript partagés (`Session`, `Challenge`, `ProgressLog`, `SessionBundle`, etc.)
- `src/services/dataService.ts` — façade unique d’accès aux données (branche Mode Démo + branche Supabase)
- `src/services/demoStore.ts` — base locale `localStorage` pré-remplie pour le Mode Démo
- `src/lib/supabase.ts` — initialisation conditionnelle du client Supabase (`isSupabaseConfigured`)
- `src/lib/stats.ts` & `src/lib/stats.test.ts` — moteur pur de scores, chronos, créneaux photo, classements et badges
- `src/lib/format.ts`, `src/lib/presets.ts`, `src/lib/imageCompression.ts` — utilitaires purs
- `src/context/AuthContext.tsx` — session utilisateur (Mode Démo ou Google OAuth Supabase)
- `src/pages/` & `src/components/` — vues React Router et composants UI
- `supabase/schema.sql` — schéma SQL complet, triggers, RLS et bucket storage `challenge-photos`

## Invariants à respecter

1. **Parité Mode Démo / Supabase** : toute lecture ou écriture ajoutée dans `src/services/dataService.ts` doit fonctionner à la fois sans `.env` (`demoStore.ts`) et avec Supabase (`supabase/schema.sql`). Ne jamais appeler `supabase` directement depuis une page ou un composant.
2. **Moteur de stats pur & soft-delete** : garder toute logique de calcul/chrono/classement dans `src/lib/stats.ts` (fonctions pures testées dans `src/lib/stats.test.ts`). Toujours ignorer les logs avec `deleted_at !== null`.
3. **UI en français & mobile-first** : tous les textes visibles utilisateur sont en français, design system **Nocturne Ardoise × Chrono Suisse** (tokens sémantiques centralisés dans `src/index.css` : `canvas #141517`, `surface #1b1d21`, `ink #f3efe7`, `sage`, `copper`, `coral`, `steel`), pensés d’abord pour mobile (PWA).
4. **TypeScript strict** : ne pas introduire de `any` non justifié ni contourner `noUnusedLocals` / `noUnusedParameters`.
5. **Vérification obligatoire** : exécuter `npm run check` avant de conclure toute modification de code, et `npm run build` dès qu’on touche aux routes, types globaux, assets ou config Vite/PWA.
6. **Sécurité & Git** : ne jamais lire/écrire/commiter de secrets dans `.env` ou `.env.local`. Travailler sur une branche dédiée et ouvrir une PR (jamais de force-push ni de push direct sur `main`).

## Skills projet disponibles

Consulter les skills dans `.agents/skills/` dès que la tâche correspond :
- `data-parity` — modifier le modèle de données, `dataService.ts`, `demoStore.ts` ou `supabase/schema.sql`
- `verify-pwa-ui` — vérifier visuellement les écrans, le responsive mobile et le build PWA
