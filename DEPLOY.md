# Guide de Déploiement 100 % Gratuit — RushDéfis

Tout cet hébergement fonctionne **sans carte bancaire (0 € / mois)** en combinant **Supabase (Free)** + **Google OAuth** + **Vercel (Hobby)**.

---

## Étape 1 — Créer ta base de données & stockage (Supabase — 0 €)

1. Va sur [https://supabase.com](https://supabase.com) et crée un compte gratuit (avec GitHub ou email).
2. Clique sur **New Project** :
   - Choisis un nom (ex: `rush-defis`), un mot de passe de base de données et la région **Europe (Paris ou Frankfurt)**.
   - Clique sur **Create new project** (~1 minute).
3. Une fois le projet prêt, ouvre le menu **SQL Editor** à gauche → **New Query**.
4. Copie-colle tout le contenu du fichier `supabase/schema.sql` de ce projet puis clique sur **Run**.
   - Cela crée automatiquement toutes les tables, la sécurité RLS, le Temps Réel (Realtime) et le bucket privé `challenge-photos` pour tes photos !
5. Récupère tes 2 clés Supabase (Supabase a récemment déplacé ces menus) :
   - **Méthode la plus rapide** : clique sur le bouton **Connect** tout en haut de la page Supabase → onglet **App Frameworks** → **React (Vite)** : tu verras directement tes 2 lignes `VITE_SUPABASE_URL` et la clé publique (`VITE_SUPABASE_ANON_KEY` / `sb_publishable_...`).
   - **Ou via les paramètres (⚙️ en bas à gauche)** :
     - **Project URL** : **Project Settings → Data API** → champ *Project URL* (`https://xxxx.supabase.co`).
     - **Clé publique (`VITE_SUPABASE_ANON_KEY`)** : **Project Settings → API Keys** → utilise soit la **Publishable key** (`sb_publishable_...`), soit clique sur l'onglet **Legacy anon, service_role API keys** pour copier la clé **`anon` `public`** (`eyJhbGci...`). Les deux fonctionnent !

### Mettre à jour une base déjà déployée (`supabase/migrations/`)

- **Installation neuve** : exécute directement `supabase/schema.sql` dans **SQL Editor** (il contient déjà l'état complet et à jour du schéma).
- **Base déjà existante** : applique uniquement les migrations incrémentales de `supabase/migrations/` dans l'ordre chronologique après la baseline `20270101000000_baseline.sql` (par exemple `supabase/migrations/20270101000001_harden_rls.sql` pour le durcissement RLS et les triggers de garde).
  - **Via Supabase Dashboard** : ouvre **SQL Editor → New Query**, colle le contenu de la migration (`20270101000001_harden_rls.sql`) puis clique sur **Run**.
  - **Via Supabase CLI** (optionnel) : `supabase db push` applique automatiquement les migrations du dossier `supabase/migrations/`.
  - Toutes les migrations sont idempotentes (`create or replace`, `drop ... if exists`) et peuvent être relancées sans risque.

---

## Étape 2 — Activer la connexion Google (Google Cloud Console — 0 €)

1. Va sur [https://console.cloud.google.com](https://console.cloud.google.com) avec ton compte Google et crée un projet (ex: `RushDefis`).
2. Va dans **API et services → Écran de consentement OAuth** (ou *Google Auth Platform*) :
   - Type : **Externe**
   - Nom de l'application : **RushDéfis**
   - Email d'assistance & développeur : ton adresse Gmail.
   - Enregistre.
3. Va dans **Identifiants → Créer des identifiants → ID client OAuth** :
   - Type d'application : **Application Web**
   - **URI de redirection autorisés** : ajoute l'URL de callback Supabase visible dans *Supabase → Authentication → Providers → Google* :
     `https://<TON-PROJECT-REF>.supabase.co/auth/v1/callback`
   - Clique sur **Créer** et copie le **Client ID** et le **Client Secret**.
4. Retourne dans **Supabase** → menu **Authentication** (icône personnages à gauche) → dans la section **Configuration**, clique sur **Sign In / Providers** (anciennement *Providers*) :
   - Descends jusqu'à **Google** et clique dessus pour l'ouvrir
   - Active **Enable Sign in with Google**
   - Colle ton **Client ID** (dans *Client IDs*) et ton **Client Secret** (dans *Client Secret (for OAuth)*) → **Save**.
   *(Astuce : c'est aussi dans ce bloc Google que tu retrouves exactement le `Callback URL (for OAuth)` à mettre côté Google Cloud.)*

---

## Étape 3 — Déployer publiquement en HTTPS (Vercel — 0 €)

1. Crée un dépôt gratuit sur [https://github.com](https://github.com) et pousse le dossier `rush-defis` dessus.
2. Va sur [https://vercel.com](https://vercel.com) → connecte-toi avec GitHub → **Add New Project** → sélectionne ton dépôt `rush-defis`.
3. Dans la section **Environment Variables**, ajoute :
   - `VITE_SUPABASE_URL` = ton Project URL Supabase
   - `VITE_SUPABASE_ANON_KEY` = ta clé `anon public` Supabase
4. Clique sur **Deploy** ! En ~45 secondes, tu obtiens ton URL publique HTTPS (ex: `https://rush-defis.vercel.app`).
5. **Dernier réglage indispensable dans Supabase** :
   - Va dans **Supabase → Authentication → URL Configuration**
   - **Site URL** : mets ton URL Vercel (`https://rush-defis.vercel.app`)
   - **Redirect URLs** : ajoute `https://rush-defis.vercel.app/**` (et `http://localhost:5173/**` si tu développes en local).

---

## Étape 4 — Installer en PWA sur téléphone

- **Sur Android (Chrome)** : ouvre ton URL Vercel → menu `⋮` → **Installer l'application** (ou clique sur le bouton *Installer* dans ton profil RushDéfis).
- **Sur iPhone (Safari)** : ouvre ton URL Vercel → bouton **Partager** → **Sur l'écran d'accueil**.

---

## Astuce bonus : éviter la mise en veille Supabase (plan gratuit)

Sur le plan gratuit Supabase, un projet sans aucune requête pendant 7 jours se met en veille (tu peux toujours le réveiller en 1 clic sur le dashboard Supabase).
Si tu veux qu'il reste réveillé toute l'année gratuitement, tu peux ajouter un workflow GitHub Actions dans `.github/workflows/keep-alive.yml` qui envoie un simple ping 2 fois par semaine sur ton URL REST Supabase.
