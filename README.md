# RushDéfis — PWA de Défis Chronométrés entre Amis

Application web progressive (PWA) publique, installable sur mobile & PC, conçue pour organiser vos marathons de défis sport & gaming chronométrés (ex: 10h), suivre l'avancement en direct avec vos amis, immortaliser 1 photo par heure et explorer toutes vos statistiques historiques.

## Lancer en local

```bash
npm install
npm run dev
```

- **Sans fichier `.env`** : l'application démarre automatiquement en **Mode Démo local** (avec un Marathon 10h en cours + 2 sessions passées pré-remplies pour tester toutes les fonctionnalités immédiatement).
- **Avec Supabase & Google Auth** : copie `.env.example` en `.env`, renseigne tes clés Supabase gratuites et suis [DEPLOY.md](./DEPLOY.md).

## Scripts utiles

- `npm run dev` — serveur de développement Vite
- `npm run test` — tests unitaires (moteur de scores, chronos, stats et badges)
- `npm run build` — vérification TypeScript + build production PWA
