import type { CreateChallengeDraft, SessionMode } from '../types';

export interface LibraryChallengeItem {
  id: string;
  tagline: string;
  draft: CreateChallengeDraft;
}

export const CHALLENGE_LIBRARY: LibraryChallengeItem[] = [
  // SPORT
  {
    id: 'lib-pompes-400',
    tagline: 'Grand classique du marathon, fractionnable en petites séries',
    draft: {
      title: '400 pompes',
      exercise_id: 'pushups',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 400,
      unit: 'pompes',
      quick_steps: [5, 10, 20, 50],
      points: 120,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-squats-250',
    tagline: 'Pour réveiller les jambes entre deux parties',
    draft: {
      title: '250 squats',
      exercise_id: 'squats',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 250,
      unit: 'squats',
      quick_steps: [10, 20, 25, 50],
      points: 100,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-abdos-300',
    tagline: 'Crunch ou relevés de jambes cumulés',
    draft: {
      title: '300 abdos',
      exercise_id: 'crunches',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 300,
      unit: 'abdos',
      quick_steps: [10, 20, 30, 50],
      points: 100,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-tractions-30',
    tagline: 'Haut du corps — chaque répétition compte',
    draft: {
      title: '30 tractions',
      exercise_id: 'pullups',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 30,
      unit: 'tractions',
      quick_steps: [1, 2, 5, 10],
      points: 120,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-burpees-100',
    tagline: 'Cardio explosif pour réveiller le groupe',
    draft: {
      title: '100 burpees',
      exercise_id: 'burpees',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 100,
      unit: 'burpees',
      quick_steps: [5, 10, 15, 20],
      points: 140,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-fentes-200',
    tagline: 'Fentes alternées (100 par jambe)',
    draft: {
      title: '200 fentes',
      exercise_id: 'lunges',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 200,
      unit: 'fentes',
      quick_steps: [10, 20, 40],
      points: 90,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-gainage-15',
    tagline: 'Tenue au chrono intégré avec bips réguliers',
    draft: {
      title: '15 min gainage',
      exercise_id: 'plank',
      category: 'sport',
      scope: 'individual',
      type: 'timer',
      target_value: 15 * 60,
      unit: 'min',
      quick_steps: [30, 60, 120],
      points: 110,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-chaise-15',
    tagline: 'Dos au mur, jambes à 90°, mental d’acier',
    draft: {
      title: '15 min chaise',
      exercise_id: 'wall_sit',
      category: 'sport',
      scope: 'individual',
      type: 'timer',
      target_value: 15 * 60,
      unit: 'min',
      quick_steps: [30, 60, 120],
      points: 110,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-corde-1000',
    tagline: 'Sauts à la corde (ou jumping jacks)',
    draft: {
      title: '1 000 sauts corde / jumping jacks',
      exercise_id: 'jump_rope',
      category: 'sport',
      scope: 'individual',
      type: 'counter',
      target_value: 1000,
      unit: 'sauts',
      quick_steps: [25, 50, 100, 200],
      points: 110,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-course-5km',
    tagline: 'Sortie extérieure ou tapis en relais collectif',
    draft: {
      title: '10 km de course en relais',
      exercise_id: 'running',
      category: 'sport',
      scope: 'collective',
      type: 'counter',
      target_value: 10,
      unit: 'km',
      quick_steps: [1, 2, 3, 5],
      points: 160,
      interval_minutes: null,
    },
  },

  // GAMING
  {
    id: 'lib-minecraft',
    tagline: 'Battre l’Ender Dragon en survie avant la fin du chrono',
    draft: {
      title: 'Finir Minecraft',
      category: 'gaming',
      scope: 'collective',
      type: 'boolean',
      target_value: 1,
      unit: '',
      quick_steps: [1],
      points: 200,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-bedwars-10',
    tagline: 'Cumuler 10 victoires en escouade',
    draft: {
      title: '10 wins Bedwars',
      category: 'gaming',
      scope: 'collective',
      type: 'counter',
      target_value: 10,
      unit: 'wins',
      quick_steps: [1, 2],
      points: 150,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-top1-br',
    tagline: 'Décrocher un Top 1 sur Fortnite, Warzone ou Apex',
    draft: {
      title: 'Top 1 Battle Royale',
      category: 'gaming',
      scope: 'collective',
      type: 'boolean',
      target_value: 1,
      unit: '',
      quick_steps: [1],
      points: 180,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-winstreak-3',
    tagline: '3 victoires consécutives sans perdre en classé',
    draft: {
      title: 'Win streak x3 en classé',
      category: 'gaming',
      scope: 'collective',
      type: 'boolean',
      target_value: 1,
      unit: '',
      quick_steps: [1],
      points: 170,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-no-death',
    tagline: 'Remporter une partie complète avec 0 mort',
    draft: {
      title: 'Victoire sans mourir',
      category: 'gaming',
      scope: 'individual',
      type: 'boolean',
      target_value: 1,
      unit: '',
      quick_steps: [1],
      points: 150,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-ranked-5',
    tagline: '5 victoires sur votre jeu compétitif du soir',
    draft: {
      title: '5 victoires classées',
      category: 'gaming',
      scope: 'collective',
      type: 'counter',
      target_value: 5,
      unit: 'wins',
      quick_steps: [1, 2],
      points: 140,
      interval_minutes: null,
    },
  },

  // FUN / PHOTO
  {
    id: 'lib-photo-horaire',
    tagline: 'Immortaliser chaque heure du marathon pour le timelapse',
    draft: {
      title: '1 photo / heure',
      category: 'fun',
      scope: 'collective',
      type: 'photo_periodic',
      target_value: 10,
      unit: 'photos',
      quick_steps: [1],
      points: 0,
      interval_minutes: 60,
    },
  },
  {
    id: 'lib-cuisine',
    tagline: 'Préparer un vrai plat ou snack maison pendant le rush',
    draft: {
      title: 'Préparer un plat maison',
      category: 'fun',
      scope: 'collective',
      type: 'boolean',
      target_value: 1,
      unit: '',
      quick_steps: [1],
      points: 80,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-blindtest',
    tagline: 'Gagner une manche de blindtest musical ou culture G',
    draft: {
      title: '3 manches de Blindtest',
      category: 'fun',
      scope: 'collective',
      type: 'counter',
      target_value: 3,
      unit: 'manches',
      quick_steps: [1],
      points: 90,
      interval_minutes: null,
    },
  },

  // AUTRE / BIEN-ETRE
  {
    id: 'lib-eau',
    tagline: 'S’hydrater régulièrement pendant les longues sessions',
    draft: {
      title: 'Boire 8 verres d’eau',
      category: 'other',
      scope: 'individual',
      type: 'counter',
      target_value: 8,
      unit: 'verres',
      quick_steps: [1, 2],
      points: 60,
      interval_minutes: null,
    },
  },
  {
    id: 'lib-etirements',
    tagline: 'Pause mobilité & étirements pour tenir jusqu’au bout',
    draft: {
      title: '10 min d’étirements',
      category: 'other',
      scope: 'individual',
      type: 'timer',
      target_value: 10 * 60,
      unit: 'min',
      quick_steps: [60, 120, 300],
      points: 70,
      interval_minutes: null,
    },
  },
];

export function scaleLibraryChallengeForDuration(
  item: LibraryChallengeItem,
  durationSeconds: number,
): CreateChallengeDraft {
  const draft: CreateChallengeDraft = {
    ...item.draft,
    quick_steps: [...item.draft.quick_steps],
  };
  if (draft.type === 'photo_periodic') {
    const intervalMin = draft.interval_minutes || 60;
    const slots = Math.max(1, Math.min(48, Math.round(durationSeconds / (intervalMin * 60))));
    draft.target_value = slots;
    draft.points = 0;
  }
  return draft;
}

export interface BuilderWorkloadSummary {
  totalChallenges: number;
  totalPoints: number;
  repsPerHourPerPerson: number;
  timerMinutesPerPerson: number;
  totalPhotos: number;
}

export function computeBuilderWorkloadSummary(params: {
  challenges: CreateChallengeDraft[];
  durationSeconds: number;
  participantsCount: number;
  mode: SessionMode;
}): BuilderWorkloadSummary {
  const { challenges, durationSeconds, participantsCount, mode } = params;
  const hours = Math.max(1 / 60, durationSeconds / 3600);
  const players = Math.max(1, participantsCount);

  let totalPoints = 0;
  let totalRepsPerPerson = 0;
  let totalTimerSecondsPerPerson = 0;
  let totalPhotos = 0;

  for (const c of challenges) {
    if (c.type !== 'photo_periodic') {
      totalPoints += Math.max(0, Math.round(c.points));
    }
    if (c.type === 'counter') {
      // Un défi individuel = cible par personne; collectif = réparti entre les joueurs en coop/équipes
      const perPerson =
        c.scope === 'collective' && mode !== 'competitive_solo'
          ? c.target_value / players
          : c.target_value;
      totalRepsPerPerson += perPerson;
    } else if (c.type === 'timer') {
      const perPersonSec =
        c.scope === 'collective' && mode !== 'competitive_solo'
          ? c.target_value / players
          : c.target_value;
      totalTimerSecondsPerPerson += perPersonSec;
    } else if (c.type === 'photo_periodic') {
      totalPhotos += Math.max(0, Math.round(c.target_value));
    }
  }

  return {
    totalChallenges: challenges.length,
    totalPoints,
    repsPerHourPerPerson: Math.ceil(totalRepsPerPerson / hours),
    timerMinutesPerPerson: Math.round(totalTimerSecondsPerPerson / 60),
    totalPhotos,
  };
}
