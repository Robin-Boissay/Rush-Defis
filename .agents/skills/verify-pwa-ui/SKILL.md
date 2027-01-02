---
name: verify-pwa-ui
description: >-
  Use after changing UI pages, components, Tailwind styles, themes, routing, or PWA/SW config
  in Rush-Defis to verify visual rendering, mobile responsiveness, console health, bundle budget,
  and E2E Playwright flows.
---

# Vérification UI, Thèmes & PWA (RushDéfis)

RushDéfis est une PWA mobile-first en français (design system **Nocturne Ardoise** `#0a0c0f` & **Plein Soleil** `#f6f4ef` × Chrono Suisse) qui fonctionne sans configuration Supabase grâce au Mode Démo local.

## Procédure

1. **Vérifications statiques, architecture & budget PWA**
   - Exécuter `npm run check && npm run build && npm run check:bundle`.
   - Vérifier que `dist/` contient `manifest.webmanifest`, le Service Worker custom `sw.js` (`src/sw.ts` via `injectManifest`), et les 4 icônes PNG (`apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `pwa-maskable-512x512.png`), sans dépasser les budgets de chunks.
2. **Suite E2E mobile automatisée**
   - Exécuter `npm run test:e2e` (Playwright Chromium mobile `390×844` contre le build preview en Mode Démo, avec garde stricte anti-`pageerror` et anti-`console.error`).
   - Si un nouveau parcours critique ou onglet a été ajouté, enrichir `e2e/critical-flows.spec.ts`.
3. **Vérification visuelle mobile (`390×844`) & desktop (`1280×800`)**
   - Tester en **Nocturne Ardoise** (`dark`) **et** en **Plein Soleil** (`light`) : contrastes lisibles, aucun bouton illisible au survol, zéro débordement horizontal (`scrollWidth <= innerWidth`).
   - Vérifier les écrans impactés (`/`, `/sessions/new`, `/sessions/:id`, `/history`, `/friends` + onglet `Ligue`, `/profile`, `/join`).
4. **Qualité runtime & langue**
   - Confirmer l’absence d’erreurs console/React et que tous les libellés ajoutés sont en français cohérent avec le reste de l’interface.
