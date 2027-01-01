import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_LIBRARY,
  computeBuilderWorkloadSummary,
  scaleLibraryChallengeForDuration,
} from './challengeLibrary';

describe('challengeLibrary', () => {
  it('scales photo_periodic target slots automatically to the session duration and keeps 0 points', () => {
    const photoItem = CHALLENGE_LIBRARY.find((i) => i.draft.type === 'photo_periodic')!;
    expect(photoItem.draft.points).toBe(0);

    const scaled6h = scaleLibraryChallengeForDuration(photoItem, 6 * 3600);
    expect(scaled6h.target_value).toBe(6);
    expect(scaled6h.points).toBe(0);

    const scaled30m = scaleLibraryChallengeForDuration(photoItem, 1800);
    expect(scaled30m.target_value).toBe(1);
    expect(scaled30m.points).toBe(0);

    // Does not mutate original catalog item
    expect(photoItem.draft.target_value).toBe(10);

    // Tous les défis photo_periodic de la bibliothèque valent 0 point
    for (const item of CHALLENGE_LIBRARY) {
      if (item.draft.type === 'photo_periodic') {
        expect(item.draft.points).toBe(0);
      }
    }
  });

  it('computes realistic per-person workload summary in coop vs solo mode and ignores photo_periodic points', () => {
    const sample = [
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-pompes-400')!.draft, // 400 individual (120 pts)
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-bedwars-10')!.draft, // 10 collective (150 pts)
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-gainage-15')!.draft, // 15 min individual (110 pts)
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-photo-horaire')!.draft, // 10 photos (0 pt)
    ];

    const coop = computeBuilderWorkloadSummary({
      challenges: sample,
      durationSeconds: 10 * 3600,
      participantsCount: 2,
      mode: 'coop',
    });

    // (400 + 10/2) / 10h = 40.5 -> ceil 41 reps/h per person
    expect(coop.totalChallenges).toBe(4);
    expect(coop.repsPerHourPerPerson).toBe(41);
    expect(coop.timerMinutesPerPerson).toBe(15);
    expect(coop.totalPhotos).toBe(10);
    expect(coop.totalPoints).toBe(380);

    // Même si un ancien draft photo_periodic avait points > 0, il vaut 0 dans le résumé
    const withLegacyPhotoPoints = computeBuilderWorkloadSummary({
      challenges: [
        ...sample.slice(0, 3),
        { ...sample[3], points: 250 },
      ],
      durationSeconds: 10 * 3600,
      participantsCount: 2,
      mode: 'coop',
    });
    expect(withLegacyPhotoPoints.totalPoints).toBe(380);
    expect(withLegacyPhotoPoints.totalPhotos).toBe(10);

    const solo = computeBuilderWorkloadSummary({
      challenges: sample,
      durationSeconds: 10 * 3600,
      participantsCount: 2,
      mode: 'competitive_solo',
    });
    // (400 + 10) / 10h = 41
    expect(solo.repsPerHourPerPerson).toBe(41);
  });
});
