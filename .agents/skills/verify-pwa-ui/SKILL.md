---
name: verify-pwa-ui
description: >-
  Use after changing UI pages, components, Tailwind styles, routing, or PWA config
  in Rush-Defis to verify visual rendering, mobile responsiveness, console health,
  and production PWA output.
---

# Vérification UI & PWA (RushDéfis)

RushDéfis est une PWA mobile-first en français (design system Nocturne Ardoise `#141517` × Chrono Suisse) qui fonctionne sans configuration Supabase grâce au Mode Démo local.

## Procédure

1. **Vérifications statiques et build PWA**
   - Exécuter `npm run check && npm run build`.
   - Vérifier que le build génère bien `dist/manifest.webmanifest` et `dist/sw.js` sans erreur TypeScript ni Vite.
2. **Démarrage en Mode Démo**
   - Vérifier que le serveur Vite tourne (`npm run dev`, port `5173`).
   - Sans `.env`, l’application charge directement le profil démo (`Alex (Toi)`) avec un Marathon 10h actif et 2 sessions passées.
3. **Parcours visuel et fonctionnel**
   - Tester en priorité sur viewport **mobile (~390×844)** puis **desktop (~1280×800)** :
     - Accueil (`/`) : affichage de la session active, chrono et boutons d’action sans débordement horizontal.
     - Session active (`/sessions/:id`) : ajout de progression sur un défi, annulation (Undo), bascule entre onglets (Défis / Classement / Photos / Activité).
     - Autres écrans touchés (`/sessions/new`, `/history`, `/stats`, `/friends`, `/profile`).
4. **Qualité runtime & langue**
   - Vérifier l’absence d’erreurs console, d’erreurs React ou de requêtes échouées inattendues.
   - Vérifier que tous les libellés ajoutés sont en français cohérent avec le reste de l’interface.
