import { describe, expect, it } from 'vitest';
import { SESSION_PRESETS } from './presets';

describe('SESSION_PRESETS integrity', () => {
  it('defines unique preset ids with positive durations and valid challenges', () => {
    expect(SESSION_PRESETS.length).toBeGreaterThanOrEqual(3);

    const ids = new Set<string>();
    for (const preset of SESSION_PRESETS) {
      expect(ids.has(preset.id)).toBe(false);
      ids.add(preset.id);

      expect(preset.name.trim().length).toBeGreaterThan(0);
      expect(preset.duration_seconds).toBeGreaterThanOrEqual(60);
      expect(preset.challenges.length).toBeGreaterThan(0);

      for (const ch of preset.challenges) {
        expect(ch.title.trim().length).toBeGreaterThan(0);
        expect(ch.target_value).toBeGreaterThan(0);
        expect(ch.quick_steps.length).toBeGreaterThan(0);
        if (ch.type === 'photo_periodic') {
          expect(ch.interval_minutes).toBeGreaterThanOrEqual(5);
          expect(ch.points).toBe(0);
        } else {
          expect(ch.points).toBeGreaterThan(0);
        }
      }
    }
  });
});
