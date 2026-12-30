import { describe, expect, it, vi } from 'vitest';
import {
  formatChallengeValue,
  formatClock,
  formatHumanDuration,
  formatMinutesSeconds,
  formatRelativeTime,
  generateInviteCode,
  getInitials,
} from './format';

describe('format utilities', () => {
  it('formats clocks and mm:ss durations safely including negative/zero values', () => {
    expect(formatClock(0)).toBe('00:00:00');
    expect(formatClock(-42)).toBe('00:00:00');
    expect(formatClock(3661)).toBe('01:01:01');
    expect(formatClock(10 * 3600)).toBe('10:00:00');

    expect(formatMinutesSeconds(0)).toBe('00:00');
    expect(formatMinutesSeconds(135)).toBe('02:15');
  });

  it('formats human durations concisely', () => {
    expect(formatHumanDuration(45)).toBe('45s');
    expect(formatHumanDuration(120)).toBe('2 min');
    expect(formatHumanDuration(150)).toBe('2min 30s');
    expect(formatHumanDuration(3600)).toBe('1h');
    expect(formatHumanDuration(5400)).toBe('1h 30min');
  });

  it('formats challenge values according to type', () => {
    expect(formatChallengeValue('boolean', 0, '')).toBe('À faire');
    expect(formatChallengeValue('boolean', 1, '')).toBe('Validé');
    expect(formatChallengeValue('timer', 180, 'min')).toBe('03:00');
    expect(formatChallengeValue('photo_periodic', 4, 'photos')).toBe('4 photos');
    expect(formatChallengeValue('counter', 25, 'pompes')).toBe('25 pompes');
    expect(formatChallengeValue('counter', 12.34, '')).toBe('12.3');
  });

  it('formats relative time across ranges', () => {
    vi.useFakeTimers();
    try {
      const now = new Date('2026-12-30T12:00:00Z');
      vi.setSystemTime(now);
      expect(formatRelativeTime(new Date(now.getTime() - 5_000).toISOString())).toBe("à l'instant");
      expect(formatRelativeTime(new Date(now.getTime() - 35_000).toISOString())).toBe('il y a 35s');
      expect(formatRelativeTime(new Date(now.getTime() - 12 * 60_000).toISOString())).toBe(
        'il y a 12 min',
      );
      expect(formatRelativeTime(new Date(now.getTime() - 3 * 3600_000).toISOString())).toBe(
        'il y a 3h',
      );
      expect(formatRelativeTime(new Date(now.getTime() - 2 * 86400_000).toISOString())).toBe(
        'il y a 2j',
      );
    } finally {
      vi.useRealTimers();
    }
  });

  it('generates valid invite codes and user initials', () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^RUSH-[A-Z2-9]{4}$/);

    expect(getInitials('Alex Martin')).toBe('AM');
    expect(getInitials('  lucas  ')).toBe('L');
    expect(getInitials('')).toBe('RD');
  });
});
