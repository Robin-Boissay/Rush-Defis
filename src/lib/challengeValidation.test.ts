import { describe, expect, it } from 'vitest';
import { validateChallengeForm, type ChallengeFormValues } from './challengeValidation';

function makeValues(overrides: Partial<ChallengeFormValues> = {}): ChallengeFormValues {
  return {
    title: '300 pompes',
    category: 'sport',
    scope: 'individual',
    type: 'counter',
    targetInput: '300',
    unit: 'pompes',
    quickStepsInput: '5, 10, 20, 50',
    pointsInput: '150',
    intervalInput: '60',
    mode: 'competitive_solo',
    ...overrides,
  };
}

describe('validateChallengeForm', () => {
  it('validates counter, timer, boolean, and photo_periodic drafts cleanly', () => {
    const counter = validateChallengeForm(makeValues());
    expect(counter.ok).toBe(true);
    if (counter.ok) {
      expect(counter.draft.target_value).toBe(300);
      expect(counter.draft.unit).toBe('pompes');
      expect(counter.draft.quick_steps).toEqual([5, 10, 20, 50]);
      expect(counter.draft.points).toBe(150);
      expect(counter.draft.interval_minutes).toBeNull();
    }

    const timer = validateChallengeForm(
      makeValues({
        title: '15 min gainage',
        type: 'timer',
        targetInput: '15',
        unit: 'ignoré',
      }),
    );
    expect(timer.ok).toBe(true);
    if (timer.ok) {
      expect(timer.draft.target_value).toBe(900);
      expect(timer.draft.unit).toBe('min');
      expect(timer.draft.quick_steps).toEqual([30, 60, 120]);
    }

    const bool = validateChallengeForm(
      makeValues({
        title: 'Finir Minecraft',
        type: 'boolean',
        targetInput: '0',
        unit: 'pompes',
      }),
    );
    expect(bool.ok).toBe(true);
    if (bool.ok) {
      expect(bool.draft.target_value).toBe(1);
      expect(bool.draft.unit).toBe('');
      expect(bool.draft.quick_steps).toEqual([1]);
      expect(bool.draft.interval_minutes).toBeNull();
    }

    const photo = validateChallengeForm(
      makeValues({
        title: '1 photo / 30 min',
        type: 'photo_periodic',
        scope: 'collective',
        targetInput: '12',
        intervalInput: '30',
        pointsInput: '150',
      }),
    );
    expect(photo.ok).toBe(true);
    if (photo.ok) {
      expect(photo.draft.target_value).toBe(12);
      expect(photo.draft.unit).toBe('photos');
      expect(photo.draft.interval_minutes).toBe(30);
      expect(photo.draft.points).toBe(0);
    }
  });

  it('rejects invalid titles, targets, intervals, quick steps, and points', () => {
    expect(validateChallengeForm(makeValues({ title: '   ' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ title: 'a'.repeat(121) })).ok).toBe(false);

    expect(validateChallengeForm(makeValues({ targetInput: '' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ targetInput: '0' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ targetInput: '-10' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ targetInput: 'abc' })).ok).toBe(false);

    expect(
      validateChallengeForm(makeValues({ type: 'timer', targetInput: '0.5' })).ok,
    ).toBe(false);
    expect(
      validateChallengeForm(makeValues({ type: 'timer', targetInput: '2000' })).ok,
    ).toBe(false);

    expect(
      validateChallengeForm(makeValues({ type: 'photo_periodic', targetInput: '1.5' })).ok,
    ).toBe(false);
    expect(
      validateChallengeForm(makeValues({ type: 'photo_periodic', targetInput: '150' })).ok,
    ).toBe(false);
    expect(
      validateChallengeForm(makeValues({ type: 'photo_periodic', intervalInput: '4' })).ok,
    ).toBe(false);
    expect(
      validateChallengeForm(makeValues({ type: 'photo_periodic', intervalInput: '1500' })).ok,
    ).toBe(false);

    expect(validateChallengeForm(makeValues({ quickStepsInput: '5, abc, 10' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ quickStepsInput: '1, 2, 3, 4, 5, 6, 7' })).ok).toBe(
      false,
    );

    expect(validateChallengeForm(makeValues({ pointsInput: '5' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ pointsInput: '12.5' })).ok).toBe(false);
    expect(validateChallengeForm(makeValues({ pointsInput: '20000' })).ok).toBe(false);
  });

  it('deduplicates quick steps, validates points in coop mode, and forces 0 points for photo_periodic in all modes', () => {
    const deduped = validateChallengeForm(
      makeValues({ quickStepsInput: '10, 5, 10, 20', targetInput: '25,5' }),
    );
    expect(deduped.ok).toBe(true);
    if (deduped.ok) {
      expect(deduped.draft.quick_steps).toEqual([10, 5, 20]);
      expect(deduped.draft.target_value).toBe(25.5);
    }

    const emptySteps = validateChallengeForm(makeValues({ quickStepsInput: '   ' }));
    expect(emptySteps.ok).toBe(true);
    if (emptySteps.ok) {
      expect(emptySteps.draft.quick_steps).toEqual([1, 5, 10, 25]);
    }

    // Mode coop : pointsInput est validé et appliqué pour counter, timer et boolean
    const coopCounter = validateChallengeForm(
      makeValues({ mode: 'coop', type: 'counter', pointsInput: '250', fallbackPoints: 100 }),
    );
    expect(coopCounter.ok).toBe(true);
    if (coopCounter.ok) {
      expect(coopCounter.draft.points).toBe(250);
    }

    const coopTimer = validateChallengeForm(
      makeValues({ mode: 'coop', type: 'timer', targetInput: '10', pointsInput: '180' }),
    );
    expect(coopTimer.ok).toBe(true);
    if (coopTimer.ok) {
      expect(coopTimer.draft.points).toBe(180);
    }

    const coopBool = validateChallengeForm(
      makeValues({ mode: 'coop', type: 'boolean', pointsInput: '300' }),
    );
    expect(coopBool.ok).toBe(true);
    if (coopBool.ok) {
      expect(coopBool.draft.points).toBe(300);
    }

    // Mode coop : rejette des points invalides sur défis non-photo
    expect(
      validateChallengeForm(makeValues({ mode: 'coop', pointsInput: 'invalid', fallbackPoints: 200 })).ok,
    ).toBe(false);
    expect(validateChallengeForm(makeValues({ mode: 'coop', pointsInput: '5' })).ok).toBe(false);

    // photo_periodic : force points = 0 sans valider pointsInput contre MIN_POINTS dans tous les modes
    for (const mode of ['coop', 'competitive_solo', 'competitive_teams'] as const) {
      for (const rawPoints of ['', '0', '5', 'invalid', '500']) {
        const res = validateChallengeForm(
          makeValues({
            mode,
            type: 'photo_periodic',
            scope: 'collective',
            targetInput: '6',
            intervalInput: '60',
            pointsInput: rawPoints,
          }),
        );
        expect(res.ok).toBe(true);
        if (res.ok) {
          expect(res.draft.points).toBe(0);
        }
      }
    }
  });
});
