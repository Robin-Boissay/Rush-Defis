import { describe, expect, it } from 'vitest';
import {
  CHALLENGE_LIBRARY,
  computeBuilderWorkloadSummary,
  scaleLibraryChallengeForDuration,
} from './challengeLibrary';

describe('challengeLibrary', () => {
  it('scales photo_periodic target slots automatically to the session duration', () => {
    const photoItem = CHALLENGE_LIBRARY.find((i) => i.draft.type === 'photo_periodic')!;
    const scaled6h = scaleLibraryChallengeForDuration(photoItem, 6 * 3600);
    expect(scaled6h.target_value).toBe(6);

    const scaled30m = scaleLibraryChallengeForDuration(photoItem, 1800);
    expect(scaled30m.target_value).toBe(1);

    // Does not mutate original catalog item
    expect(photoItem.draft.target_value).toBe(10);
  });

  it('computes realistic per-person workload summary in coop vs solo mode', () => {
    const sample = [
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-pompes-400')!.draft, // 400 individual
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-bedwars-10')!.draft, // 10 collective
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-gainage-15')!.draft, // 15 min individual
      CHALLENGE_LIBRARY.find((i) => i.id === 'lib-photo-horaire')!.draft, // 10 photos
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
    expect(coop.totalPoints).toBe(480);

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
