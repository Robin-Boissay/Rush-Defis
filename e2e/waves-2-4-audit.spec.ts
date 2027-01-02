import { expect, test as base, type Page } from '@playwright/test';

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

/**
 * Vérifie à la fois l'absence de débordement global (`scrollWidth <= innerWidth`)
 * ET qu'aucun élément enfant visible (hors conteneurs `overflow-x-auto`/`scroll`
 * volontaires et primitives internes SVG) ne dépasse du viewport mobile 390px
 * même lorsque `overflow-x: clip` est actif sur le conteneur racine.
 */
async function assertNoMobileOverflow(page: Page, contextLabel: string) {
  const report = await page.evaluate(() => {
    const vw = window.innerWidth;
    const docOverflow = document.documentElement.scrollWidth > vw;
    const offenders: string[] = [];

    for (const el of Array.from(document.querySelectorAll('main *, header *, nav *'))) {
      if (el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg') continue;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        continue;
      }

      // Ignorer les éléments volontairement contenus dans un scroller horizontal (onglets, tableaux)
      let parent: HTMLElement | null = el.parentElement;
      let insideScroller = false;
      while (parent) {
        const ps = window.getComputedStyle(parent);
        if (ps.overflowX === 'auto' || ps.overflowX === 'scroll') {
          insideScroller = true;
          break;
        }
        parent = parent.parentElement;
      }
      if (insideScroller) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && rect.right > vw + 1) {
        const cls = typeof el.className === 'string' ? el.className.slice(0, 40) : '';
        offenders.push(`${el.tagName}.${cls} (right=${Math.round(rect.right)}, vw=${vw})`);
        if (offenders.length >= 5) break;
      }
    }

    return {
      docOverflow,
      scrollWidth: document.documentElement.scrollWidth,
      vw,
      offenders,
    };
  });

  expect(
    report.docOverflow,
    `[${contextLabel}] scrollWidth ${report.scrollWidth} > ${report.vw}`,
  ).toBe(false);
  expect(report.offenders, `[${contextLabel}] éléments dépassant du viewport mobile`).toEqual([]);
}

test.describe('Audit Vagues 2–4 (Ligues, Invité, Thèmes, Hors-ligne & Mobile 390×844)', () => {
  test('1. Ligues : périodes, 4 métriques, podium, profil ami & ajout d’un ami en attente', async ({
    page,
  }) => {
    await page.goto('/friends?tab=league');

    const leagueTab = page.getByRole('tab', { name: /^Ligue/i });
    const friendsTab = page.getByRole('tab', { name: /^Mes Amis/i });
    await expect(leagueTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/SAISON ·/i)).toBeVisible();
    await expect(page.getByText(/4 joueurs/)).toBeVisible();
    await assertNoMobileOverflow(page, 'league-month');

    // Bascule de période : Ce mois-ci <-> Tout temps
    const periodGroup = page.getByRole('group', { name: 'Période du classement' });
    const monthBtn = periodGroup.getByRole('button', { name: 'Ce mois-ci' });
    const allTimeBtn = periodGroup.getByRole('button', { name: 'Tout temps' });

    await expect(monthBtn).toHaveAttribute('aria-pressed', 'true');
    await allTimeBtn.click();
    await expect(allTimeBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('SAISON · Tout temps')).toBeVisible();
    await expect(page.getByText(/4 joueurs/)).toBeVisible();

    const fullRanking = page.locator('section[aria-label="Classement complet de la ligue"]');
    for (const playerName of ['Alex', 'Lucas', 'Emma', 'Hugo']) {
      await expect(fullRanking.getByText(playerName).first()).toBeVisible();
    }

    // Parcours des 4 métriques (Heures, Répétitions, Sessions, Séries)
    const metricGroup = page.getByRole('group', { name: 'Critère de classement' });
    const metrics = [
      { label: 'Heures', podiumHeading: 'Podium · Heures de rush' },
      { label: 'Répétitions', podiumHeading: 'Podium · Répétitions' },
      { label: 'Sessions', podiumHeading: 'Podium · Sessions jouées' },
      { label: 'Séries', podiumHeading: 'Podium · Semaines actives' },
    ] as const;

    for (const metric of metrics) {
      const btn = metricGroup.getByRole('button', { name: metric.label, exact: true });
      await btn.click();
      await expect(btn).toHaveAttribute('aria-pressed', 'true');
      await expect(
        page.getByRole('heading', { level: 2, name: metric.podiumHeading }),
      ).toBeVisible();
      await expect(page.getByText(`Tri : ${metric.label}`)).toBeVisible();
    }
    await assertNoMobileOverflow(page, 'league-all-time');

    // Navigation vers le profil d'un ami depuis le classement complet
    await fullRanking.getByRole('link', { name: /Lucas/i }).click();
    await expect(page).toHaveURL(/\/friends\/demo-user-lucas/);
    await expect(page.getByRole('heading', { level: 1, name: 'Lucas' })).toBeVisible();
    await assertNoMobileOverflow(page, 'friend-profile-lucas');

    // Retour sur Mes Amis -> accepter la demande reçue de Chloé -> vérifier 5 joueurs en Ligue
    await page.goto('/friends');
    await expect(friendsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Chloé').first()).toBeVisible();
    await page.getByRole('button', { name: 'Accepter' }).first().click();

    await leagueTab.click();
    await expect(leagueTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText(/5 joueurs/)).toBeVisible();
    await assertNoMobileOverflow(page, 'league-after-accept');
  });

  test('2. Mode Invité complet : badge Hero, états vides propres, /join et liaison Google', async ({
    page,
  }) => {
    await page.goto('/profile?tab=settings');
    await page.getByRole('button', { name: 'Se déconnecter' }).click();

    // Connexion en mode invité
    const guestInput = page.getByLabel(/Continuer en invité/i);
    await expect(guestInput).toBeVisible();
    await assertNoMobileOverflow(page, 'login-page');
    await guestInput.fill('Camille');
    await page.getByRole('button', { name: 'Entrer', exact: true }).click();
    await expect(guestInput).toBeHidden();

    // Profil invité (Statistiques) : badge Hero + état vide 0 session cohérent
    await page.goto('/profile');
    await expect(page.getByRole('heading', { level: 1, name: 'Camille' })).toBeVisible();

    const heroGuestBadge = page.getByRole('button', { name: /Session invité · Lier Google/i });
    await expect(heroGuestBadge).toBeVisible();
    await expect(page.getByText('Aucune session enregistrée pour le moment.')).toBeVisible();
    await expect(page.getByText(/pour ce mode de jeu/i)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Créer une session' })).toBeVisible();
    await assertNoMobileOverflow(page, 'guest-profile-stats');

    // Clic sur le badge Hero -> bascule sur Paramètres et affiche l'encart d'upgrade Google
    await heroGuestBadge.click();
    await expect(
      page.getByRole('tablist', { name: 'Sections du profil' }).getByRole('tab', {
        name: 'Paramètres',
      }),
    ).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByText('Session invité active')).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 2, name: 'Compte invité — Lie ton compte Google' }),
    ).toBeVisible();
    await expect(page.getByText('Démo invité')).toBeVisible();
    await assertNoMobileOverflow(page, 'guest-profile-settings');

    // État vide propre dans la Ligue en mode Invité
    await page.goto('/friends?tab=league');
    await expect(page.getByText('Tu es encore seul dans ta ligue')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Ajouter des amis' })).toBeVisible();
    await assertNoMobileOverflow(page, 'guest-league-empty');

    // Rejoindre une session live via /join (code Démo 10H0)
    await page.goto('/join');
    await page.getByRole('button', { name: /10H0/i }).click();
    await page.getByRole('button', { name: 'Rejoindre la session' }).click();
    await expect(page).toHaveURL(/\/sessions\/demo-session-live/);
    await expect(page.getByRole('heading', { level: 3, name: '10 wins Bedwars' })).toBeVisible();

    // Retour dans Paramètres -> lier le compte Google et vérifier la disparition des bannières invité
    await page.goto('/profile?tab=settings');
    await page.getByRole('button', { name: 'Lier mon compte Google' }).click();
    await expect(page.getByText(/Compte Google lié !/i)).toBeVisible();
    await expect(page.getByText('Session invité active')).toBeHidden();
    await expect(heroGuestBadge).toBeHidden();
  });

  test('3. Thème Nocturne ↔ Plein Soleil : persistance reload, meta theme-color & Paramètres sans troncature', async ({
    page,
  }) => {
    await page.goto('/');

    const html = page.locator('html');
    const themeColorMeta = page.locator('meta[name="theme-color"]');

    await expect(html).toHaveClass(/\bdark\b/);
    await expect(themeColorMeta).toHaveAttribute('content', '#0a0c0f');

    // Bascule via le header vers Plein Soleil
    await page.getByRole('button', { name: 'Passer en mode Plein Soleil' }).click();
    await expect(html).toHaveClass(/\blight\b/);
    await expect(html).not.toHaveClass(/\bdark\b/);
    await expect(themeColorMeta).toHaveAttribute('content', '#f6f4ef');
    expect(await page.evaluate(() => localStorage.getItem('rush_defis_theme_v1'))).toBe('light');

    // Persistance après rechargement complet
    await page.reload();
    await expect(html).toHaveClass(/\blight\b/);
    await expect(themeColorMeta).toHaveAttribute('content', '#f6f4ef');

    // Sélecteur 3 options dans Profil -> Paramètres
    await page.goto('/profile?tab=settings');
    const themeGroup = page.getByRole('group', { name: 'Choix du thème d’apparence' });
    const lightBtn = themeGroup.getByRole('button', { name: 'Plein Soleil' });
    const darkBtn = themeGroup.getByRole('button', { name: 'Nocturne' });
    const systemBtn = themeGroup.getByRole('button', { name: 'Système' });

    await expect(lightBtn).toHaveAttribute('aria-pressed', 'true');

    // Vérification stricte : le libellé "Plein Soleil" n'est PAS tronqué à 390px
    const pleinSoleilTruncated = await lightBtn.locator('span').evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(
      pleinSoleilTruncated.scrollWidth,
      `"Plein Soleil" tronqué (${pleinSoleilTruncated.scrollWidth}px > ${pleinSoleilTruncated.clientWidth}px)`,
    ).toBeLessThanOrEqual(pleinSoleilTruncated.clientWidth + 1);

    // Retour Nocturne
    await darkBtn.click();
    await expect(darkBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(html).toHaveClass(/\bdark\b/);
    await expect(themeColorMeta).toHaveAttribute('content', '#0a0c0f');
    expect(await page.evaluate(() => localStorage.getItem('rush_defis_theme_v1'))).toBe('dark');

    // Mode Système + persistance reload
    await systemBtn.click();
    await expect(systemBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText(/^Actif : (Nocturne|Plein Soleil)$/)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('rush_defis_theme_v1'))).toBe('system');

    await page.reload();
    expect(await page.evaluate(() => localStorage.getItem('rush_defis_theme_v1'))).toBe('system');
    await expect(
      page
        .getByRole('group', { name: 'Choix du thème d’apparence' })
        .getByRole('button', { name: 'Système' }),
    ).toHaveAttribute('aria-pressed', 'true');
  });

  test('4. Mode hors-ligne & file de synchro : bannière, pill en-tête et auto-flush au retour réseau', async ({
    context,
    page,
  }) => {
    await page.goto('/sessions/demo-session-live');

    const bedwarsCard = page.locator('article').filter({
      has: page.getByRole('heading', { level: 3, name: '10 wins Bedwars' }),
    });
    await expect(bedwarsCard).toBeVisible();
    await expect(bedwarsCard).toContainText('6 / 10 wins');

    try {
      // Passage hors ligne réel au niveau du contexte navigateur
      await context.setOffline(true);

      const offlineBanner = page.getByText('Hors ligne — Mode Démo local toujours opérationnel.');
      await expect(offlineBanner).toBeVisible();

      // L'incrément optimiste local reste fonctionnel hors ligne
      await bedwarsCard.getByRole('button', { name: '+1', exact: true }).click();
      await expect(bedwarsCard).toContainText('7 / 10 wins');

      // Injection d'une action authentique dans la file hors-ligne locale
      await page.evaluate(() => {
        const queued = [
          {
            id: 'e2e-offline-q1',
            type: 'add_log',
            sessionId: 'demo-session-live',
            challengeId: 'ch-s1-3',
            userId: 'demo-user-me',
            deltaValue: 1,
            slotIndex: null,
            note: 'Action hors ligne E2E',
            createdAt: new Date().toISOString(),
            attempts: 0,
            lastError: null,
          },
        ];
        localStorage.setItem('rush_defis_offline_queue_v1', JSON.stringify(queued));
        window.dispatchEvent(
          new CustomEvent('rush-defis-offline-queue-update', { detail: { count: 1 } }),
        );
      });

      // Vérifier la bannière globale Layout (sans bouton Synchroniser tant que hors ligne)
      // ET la pilule dans SessionHeader sans débordement mobile
      const pendingBanner = page.getByText(/1 action en attente de synchro/i);
      const headerPill = page.getByText('1 en attente', { exact: true });
      await expect(pendingBanner).toBeVisible();
      await expect(page.getByRole('button', { name: 'Synchroniser' })).toBeHidden();
      await expect(headerPill).toBeVisible();
      await assertNoMobileOverflow(page, 'session-offline-queue');

      // Retour réseau -> OfflineSyncManager vide automatiquement la file et applique le +1
      await context.setOffline(false);

      await expect(offlineBanner).toBeHidden();
      await expect(pendingBanner).toBeHidden();
      await expect(headerPill).toBeHidden();
      await expect(bedwarsCard).toContainText('8 / 10 wins');

      const remainingQueue = await page.evaluate(() =>
        localStorage.getItem('rush_defis_offline_queue_v1'),
      );
      expect(remainingQueue).toBeNull();
    } finally {
      await context.setOffline(false);
    }
  });

  test('5. Audit multi-écrans mobile 390×844 (Nocturne + Plein Soleil) & Scanner QR fallback', async ({
    page,
  }) => {
    for (const theme of ['dark', 'light'] as const) {
      await page.goto('/');
      await page.evaluate((targetTheme) => {
        localStorage.setItem('rush_defis_theme_v1', targetTheme);
      }, theme);
      await page.reload();

      const html = page.locator('html');
      await expect(html).toHaveClass(new RegExp(`\\b${theme}\\b`));

      // 1. Accueil
      await expect(page.getByRole('heading', { level: 1, name: 'Salut Alex' })).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:home`);

      // 2. Wizard création de session (Étapes 1 à 3)
      await page.goto('/sessions/new');
      await expect(page.getByText(/Étape 1 \/ 3/)).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:create-step-1`);

      await page.getByLabel('Nom de la session').fill(`Audit ${theme}`);
      await page.getByRole('button', { name: /Suivant · Défis/ }).click();
      await expect(page.getByText(/Étape 2 \/ 3/)).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:create-step-2`);

      const exerciseInput = page.getByPlaceholder(/Rechercher un exercice/i);
      await exerciseInput.fill('50 squats');
      await exerciseInput.press('Escape');
      await page.getByRole('button', { name: 'Ajouter à la liste' }).click();
      await page.getByRole('button', { name: /Suivant · Amis/ }).click();
      await expect(page.getByText(/Étape 3 \/ 3/)).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:create-step-3`);

      // 3. Session live (Défis, Équipe, Fil Live, Photos, Stats/Recharts)
      await page.goto('/sessions/demo-session-live');
      const sessionTabs = page.getByRole('tablist', { name: 'Sections de la session' });
      await expect(sessionTabs).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:session-challenges`);

      for (const tabName of [/^Équipe/, /^Fil Live/, /^Photos/, /^Stats/]) {
        const tab = sessionTabs.getByRole('tab', { name: tabName });
        await tab.click();
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        if (tabName.source.includes('Stats')) {
          await expect(page.getByText('Rythme heure par heure')).toBeVisible();
        }
        await assertNoMobileOverflow(page, `${theme}:session-${tabName.source}`);
      }

      // 4. Amis & Ligue
      await page.goto('/friends');
      await expect(page.getByRole('tab', { name: /^Mes Amis/i })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await assertNoMobileOverflow(page, `${theme}:friends-list`);

      await page.getByRole('tab', { name: /^Ligue/i }).click();
      await expect(page.getByText(/SAISON ·/i)).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:friends-league`);

      // 5. Profil (Statistiques, Trophées, Paramètres)
      await page.goto('/profile');
      const profileTabs = page.getByRole('tablist', { name: 'Sections du profil' });
      await expect(profileTabs.getByRole('tab', { name: 'Statistiques' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      await assertNoMobileOverflow(page, `${theme}:profile-stats`);

      await profileTabs.getByRole('tab', { name: /^Trophées/ }).click();
      await expect(
        page.getByRole('heading', { level: 2, name: /Trophées de carrière/i }),
      ).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:profile-trophies`);

      await profileTabs.getByRole('tab', { name: 'Paramètres' }).click();
      await expect(page.getByRole('heading', { level: 2, name: 'Identité' })).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:profile-settings`);

      // 6. Historique
      await page.goto('/history');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:history`);

      // 7. Rejoindre + Scanner QR fallback manuel
      await page.goto('/join');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Rejoindre une session' }),
      ).toBeVisible();
      await assertNoMobileOverflow(page, `${theme}:join`);

      await page.getByRole('button', { name: 'Scanner un QR code' }).click();
      const qrDialog = page.getByRole('dialog');
      await expect(qrDialog).toBeVisible();

      const fallbackInput = qrDialog.getByPlaceholder(/Colle un lien \/join\/10H0/i);
      await expect(fallbackInput).toBeVisible();
      await fallbackInput.fill('10H0');
      await expect(qrDialog.getByText(/Code détecté : 10H0/i)).toBeVisible();

      await qrDialog.getByRole('button', { name: 'Fermer le scanner QR' }).click();
      await expect(qrDialog).toBeHidden();
    }
  });
});
