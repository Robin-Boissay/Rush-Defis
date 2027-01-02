import { expect, test as base } from '@playwright/test';

const test = base.extend<{ assertNoRuntimeErrors: void }>({
  assertNoRuntimeErrors: [
    async ({ page }, use) => {
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      // Évite les erreurs réseau externes sur Google Fonts en environnement isolé / CI
      await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (route) =>
        route.fulfill({ status: 200, contentType: 'text/css', body: '' }),
      );

      page.on('pageerror', (error) => {
        pageErrors.push(error.message);
      });

      page.on('console', (message) => {
        if (message.type() === 'error') {
          consoleErrors.push(message.text());
        }
      });

      await use();

      expect(pageErrors, 'Erreurs JS non interceptées (pageerror)').toEqual([]);
      expect(consoleErrors, 'Erreurs console critiques').toEqual([]);
    },
    { auto: true },
  ],
});

test.describe('Parcours critiques RushDéfis (Mode Démo mobile)', () => {
  test('1. Accueil mobile sans débordement & bascule Thème Plein Soleil', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { level: 1, name: 'Salut Alex' })).toBeVisible();
    await expect(page.getByText('Marathon 10h — Spécial Vacances')).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    const html = page.locator('html');
    await expect(html).toHaveClass(/\bdark\b/);

    await page.getByRole('button', { name: 'Passer en mode Plein Soleil' }).click();
    await expect(html).toHaveClass(/\blight\b/);
    await expect(html).not.toHaveClass(/\bdark\b/);

    await page.getByRole('button', { name: 'Passer en mode Nocturne' }).click();
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(html).not.toHaveClass(/\blight\b/);
  });

  test('2. Session active : Optimistic UI, Undo, tiroir détails et onglets', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /Marathon 10h — Spécial Vacances/i }).click();
    await expect(page).toHaveURL(/\/sessions\/demo-session-live/);

    const bedwarsCard = page.locator('article').filter({
      has: page.getByRole('heading', { level: 3, name: '10 wins Bedwars' }),
    });
    await expect(bedwarsCard).toBeVisible();
    await expect(bedwarsCard).toContainText('6 / 10 wins');
    await expect(bedwarsCard).toContainText('60%');
    // Zéro mention de points arbitraires en mode Coop sur la carte
    await expect(bedwarsCard).not.toContainText(/\bpts\b/i);

    // Incrément optimiste +1
    await bedwarsCard.getByRole('button', { name: '+1', exact: true }).click();
    await expect(bedwarsCard).toContainText('7 / 10 wins');
    await expect(bedwarsCard).toContainText('70%');

    // Annulation via le toast Undo non bloquant (positionné en haut d'écran)
    const toast = page.getByTestId('session-toast');
    await expect(toast).toBeVisible();
    const toastBox = await toast.boundingBox();
    expect(toastBox).not.toBeNull();
    expect(toastBox!.y).toBeLessThan(80);
    const undoButton = toast.getByRole('button', { name: 'Annuler', exact: true });
    await expect(undoButton).toBeVisible();
    await undoButton.click();
    await expect(bedwarsCard).toContainText('6 / 10 wins');
    await expect(bedwarsCard).toContainText('60%');

    // Défi chrono : CTA « Lancer le chrono » au repos et +2m replié dans « Détails · bips / saisie manuelle »
    const wallSitCard = page.locator('article').filter({
      has: page.getByRole('heading', { level: 3, name: '15 min chaise' }),
    });
    await wallSitCard.scrollIntoViewIfNeeded();
    await expect(wallSitCard.getByRole('button', { name: 'Lancer le chrono' })).toBeVisible();
    const timerDetailsToggle = wallSitCard.getByRole('button', { name: /Détails/i });
    await expect(timerDetailsToggle).toHaveAttribute('aria-expanded', 'false');
    await timerDetailsToggle.click();
    await expect(timerDetailsToggle).toHaveAttribute('aria-expanded', 'true');
    const plus2mBtn = wallSitCard.getByRole('button', { name: '+2m', exact: true });
    await plus2mBtn.click();
    await expect(toast).toBeVisible();
    await plus2mBtn.click();
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Fermer la notification' }).click();
    await expect(toast).toBeHidden();
    await bedwarsCard.scrollIntoViewIfNeeded();

    // Ouverture du tiroir détails compteur (saisie libre / note)
    const detailsToggle = bedwarsCard.getByRole('button', { name: /Détails/i });
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'false');
    await detailsToggle.click();
    await expect(detailsToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(bedwarsCard.getByLabel('Quantité personnalisée')).toBeVisible();
    await expect(bedwarsCard.getByLabel('Note rapide')).toBeVisible();

    // Bascule Vue Compacte / Cartes + dépliage en place
    const viewGroup = page.getByRole('group', { name: /Mode d’affichage des défis/i });
    const compactBtn = viewGroup.getByRole('button', { name: 'Compacte' });
    const cardsBtn = viewGroup.getByRole('button', { name: 'Cartes' });
    await compactBtn.click();
    await expect(compactBtn).toHaveAttribute('aria-pressed', 'true');
    const hasCompactOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasCompactOverflow).toBe(false);

    // Dépliage en place d'une ligne compacte puis repli
    await page.getByRole('button', { name: /10 wins Bedwars/i }).first().click();
    await expect(bedwarsCard).toBeVisible();
    const collapseBtn = bedwarsCard.getByRole('button', { name: /Réduire/i });
    await expect(collapseBtn).toBeVisible();
    await collapseBtn.click();
    await cardsBtn.click();
    await expect(cardsBtn).toHaveAttribute('aria-pressed', 'true');

    // Navigation entre les onglets (Équipe sans pts en Coop / Fil Live / Photos / Défis)
    const tablist = page.getByRole('tablist', { name: 'Sections de la session' });

    const leaderboardTab = tablist.getByRole('tab', { name: /^Équipe/ });
    await leaderboardTab.click();
    await expect(leaderboardTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Lucas').first()).toBeVisible();
    await expect(page.getByText(/contrib\. équipe|de l['’]effort/i).first()).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/\b\d+\s*pts\b/i);

    const feedTab = tablist.getByRole('tab', { name: /^Fil Live/ });
    await feedTab.click();
    await expect(feedTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByLabel('Filtrer par joueur')).toBeVisible();

    const photosTab = tablist.getByRole('tab', { name: /^Photos/ });
    await photosTab.click();
    await expect(photosTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/créneaux immortalisés/i)).toBeVisible();

    const challengesTab = tablist.getByRole('tab', { name: /^Défis/ });
    await challengesTab.click();
    await expect(challengesTab).toHaveAttribute('aria-selected', 'true');
    await expect(bedwarsCard).toBeVisible();
  });

  test('3. Création de session (Wizard 3 étapes + création 2 taps), salle d’attente et lancement', async ({
    page,
  }) => {
    await page.goto('/sessions/new');

    await expect(page.getByRole('heading', { level: 1, name: 'Créer une session' })).toBeVisible();
    await expect(page.getByText(/Étape 1 \/ 3/)).toBeVisible();

    // Panneau Lancement express fermé par défaut
    const quickStartToggle = page.getByRole('button', {
      name: /Lancement express · Presets & modèles/i,
    });
    await expect(quickStartToggle).toHaveAttribute('aria-expanded', 'false');

    // En Mode Démo, Alex possède 1 modèle favori : à l'ouverture on tombe direct sur Mes modèles
    await quickStartToggle.click();
    await expect(quickStartToggle).toHaveAttribute('aria-expanded', 'true');
    const templatesTabBtn = page.getByRole('button', { name: /^Mes modèles \(/ });
    const presetsTabBtn = page.getByRole('button', { name: /^Prêts à jouer \(3\)/ });
    await expect(templatesTabBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(presetsTabBtn).toHaveAttribute('aria-pressed', 'false');

    // Retrait du seul favori -> fermeture puis réouverture -> on tombe sur les 3 presets de l'app
    await page.getByRole('button', { name: /Retirer .* des modèles/i }).click();
    await expect(page.getByRole('button', { name: /^Mes modèles \(0\)/ })).toBeVisible();
    await quickStartToggle.click();
    await expect(quickStartToggle).toHaveAttribute('aria-expanded', 'false');
    await quickStartToggle.click();
    await expect(presetsTabBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Marathon 10h — Gaming & Sport')).toBeVisible();
    await quickStartToggle.click();

    // Étape 1 : Format & durée
    await page.getByLabel('Nom de la session').fill('Session E2E Chrono');
    await page.getByRole('button', { name: /Suivant · Défis/ }).click();

    // Étape 2 : Création rapide 2 taps via ExercisePicker (format auto-replié)
    await expect(page.getByText(/Étape 2 \/ 3/)).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: /Liste des défis \(0\)/ }),
    ).toBeVisible();

    const exerciseInput = page.getByPlaceholder(/Rechercher un exercice/i);
    await exerciseInput.click();
    await exerciseInput.fill('Pompes');
    await page.getByRole('option', { name: /Pompes/i }).first().click();

    // Format automatiquement replié derrière « Personnaliser le format »
    const customizeFormatBtn = page.getByRole('button', { name: /Personnaliser le format/i });
    await expect(customizeFormatBtn).toBeVisible();
    await expect(customizeFormatBtn).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('button', { name: 'Ajouter à la liste' }).click();

    await expect(
      page.getByRole('heading', { level: 2, name: /Liste des défis \(1\)/ }),
    ).toBeVisible();
    await expect(page.getByText(/Pompes/i).first()).toBeVisible();
    await page.getByRole('button', { name: /Suivant · Amis/ }).click();

    // Étape 3 : Récapitulatif & création
    await expect(page.getByText(/Étape 3 \/ 3/)).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Session E2E Chrono' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Inviter des amis' })).toBeVisible();
    await page.getByRole('button', { name: 'Créer la session' }).click();

    // Salle d'attente puis lancement
    await expect(page).toHaveURL(/\/sessions\/(?!new$).+/);
    await expect(page.getByText('Salle d’attente')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Session E2E Chrono' })).toBeVisible();

    await page.getByRole('button', { name: 'Lancer la session' }).click();
    await expect(page.getByText('Salle d’attente')).toBeHidden();
    await expect(page.getByRole('tablist', { name: 'Sections de la session' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 3, name: /Pompes/i })).toBeVisible();
  });

  test('4. Amis & Ligue puis onglets Profil (Statistiques, Trophées, Paramètres)', async ({
    page,
  }) => {
    await page.goto('/friends');

    const friendsTab = page.getByRole('tab', { name: /^Mes Amis/i });
    const leagueTab = page.getByRole('tab', { name: /^Ligue/i });

    await expect(friendsTab).toBeVisible();
    await expect(friendsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Lucas').first()).toBeVisible();

    await leagueTab.click();
    await expect(leagueTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Tout temps').first()).toBeVisible();
    await page.getByText('Tout temps').first().click();
    await expect(page.getByText('Répétitions').first()).toBeVisible();
    await expect(page.getByText(/Alex/i).first()).toBeVisible();
    await expect(page.getByText(/Lucas/i).first()).toBeVisible();

    // Navigation vers le profil via la barre mobile
    await page
      .getByRole('navigation', { name: 'Navigation mobile' })
      .getByRole('link', { name: 'Profil' })
      .click();
    await expect(page).toHaveURL(/\/profile/);
    await expect(page.getByRole('heading', { level: 1, name: 'Alex (Toi)' })).toBeVisible();

    const profileTabs = page.getByRole('tablist', { name: 'Sections du profil' });
    await expect(profileTabs.getByRole('tab', { name: 'Statistiques' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    const trophiesTab = profileTabs.getByRole('tab', { name: /^Trophées/ });
    await trophiesTab.click();
    await expect(trophiesTab).toHaveAttribute('aria-selected', 'true');
    await expect(
      page.getByRole('heading', { level: 2, name: /Trophées de carrière/i }),
    ).toBeVisible();

    const settingsTab = profileTabs.getByRole('tab', { name: 'Paramètres' });
    await settingsTab.click();
    await expect(settingsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { level: 2, name: 'Identité' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Se déconnecter' })).toBeVisible();
  });

  test('5. Mode Invité sans compte après déconnexion', async ({ page }) => {
    await page.goto('/profile?tab=settings');

    const signOutButton = page.getByRole('button', { name: 'Se déconnecter' });
    await expect(signOutButton).toBeVisible();
    await signOutButton.click();

    // Arrivée sur LoginPage
    const guestInput = page.getByLabel(/Continuer en invité/i);
    await expect(guestInput).toBeVisible();
    await guestInput.fill('Camille');
    await page.getByRole('button', { name: 'Entrer', exact: true }).click();

    // Une fois connecté en invité, vérifier l'accès à l'accueil en tant que Camille
    await expect(guestInput).toBeHidden();
    if (new URL(page.url()).pathname !== '/') {
      await expect(page.getByText('Session invité active')).toBeVisible();
      await page
        .getByRole('navigation', { name: 'Navigation mobile' })
        .getByRole('link', { name: 'Accueil' })
        .click();
    }

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Salut Camille' })).toBeVisible();
  });

  test('6. Compétitif Solo · Au chrono : création, départ commun, arrivée figée, classement et Undo', async ({
    page,
  }) => {
    await page.goto('/sessions/new');

    // Étape 1 : choisir Compétitif Solo -> Au chrono (sans 4e mode)
    await page.getByLabel('Nom de la session').fill('Sprint 100 Pompes');
    await page.getByRole('button', { name: /Compétitif Solo/i }).click();

    const ruleGroup = page.getByRole('group', { name: 'Règle de classement Compétitif Solo' });
    await expect(ruleGroup).toBeVisible();
    await ruleGroup.getByRole('button', { name: /Au chrono/i }).click();

    // Limite optionnelle par défaut sur « Aucune limite »
    await expect(page.getByRole('button', { name: 'Aucune limite' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.getByRole('button', { name: /Suivant · Défis/ }).click();

    // Étape 2 : ajouter « Pompes » (100 pompes par défaut, sans points ni choix de portée)
    const exerciseInput = page.getByPlaceholder(/Rechercher un exercice/i);
    await exerciseInput.click();
    await exerciseInput.fill('Pompes');
    await page.getByRole('option', { name: /Pompes/i }).first().click();
    await page.getByRole('button', { name: 'Ajouter à la liste' }).click();
    await expect(
      page.getByRole('heading', { level: 2, name: /Liste des défis \(1\)/ }),
    ).toBeVisible();
    await page.getByRole('button', { name: /Suivant · Amis/ }).click();

    // Étape 3 : récap Solo · Au chrono + Sans limite + inviter Lucas pour tester la course à 2
    await expect(page.getByText('Solo · Au chrono')).toBeVisible();
    await expect(page.getByText('Sans limite')).toBeVisible();
    await page.getByText('Lucas', { exact: false }).first().click();
    await page.getByRole('button', { name: 'Créer la session' }).click();

    // Lobby : mode Solo · Au chrono & Top départ ensemble
    await expect(page).toHaveURL(/\/sessions\/(?!new$).+/);
    await expect(page.getByText('Chrono libre')).toBeVisible();
    await page.getByRole('button', { name: 'Top départ' }).click();

    // Live : en-tête Chrono montant + aucune mention de points sur la carte
    await expect(page.getByText('Solo · Au chrono')).toBeVisible();
    const pushupsCard = page.locator('article').filter({
      has: page.getByRole('heading', { level: 3, name: /Pompes/i }),
    });
    await expect(pushupsCard).toBeVisible();
    await expect(pushupsCard).not.toContainText(/\bpts\b/i);

    // Finir les 100 pompes (2 x +50) -> chrono figé #1 pendant que Lucas est encore en course
    await pushupsCard.getByRole('button', { name: '+50', exact: true }).click();
    await expect(pushupsCard).toContainText('50 / 100');
    await pushupsCard.getByRole('button', { name: '+50', exact: true }).click();

    await expect(page.getByText(/Terminé en \d{2}:\d{2}/i).first()).toBeVisible();
    await expect(page.getByText(/1\/2 arrivé/i)).toBeVisible();

    // Onglet Classement : Alex arrivé (#1 chrono), Lucas en cours (0%)
    const tablist = page.getByRole('tablist', { name: 'Sections de la session' });
    const leaderboardTab = tablist.getByRole('tab', { name: /^Classement/ });
    await leaderboardTab.click();
    await expect(page.getByText(/Arrivés \(1\)/i)).toBeVisible();
    await expect(page.getByText(/En cours \(1\)/i)).toBeVisible();
    await expect(page.getByText('Meilleur chrono')).toBeVisible();
    await expect(page.locator('main')).not.toContainText(/\b\d+\s*pts\b/i);

    // Vérifier absence de débordement horizontal sur 390px en Nocturne et Plein Soleil
    const darkOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(darkOverflow).toBe(false);
    await page.getByRole('button', { name: 'Passer en mode Plein Soleil' }).click();
    const lightOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(lightOverflow).toBe(false);
  });
});
