import { describe, expect, it } from 'vitest';
import { parseInviteCode } from './inviteCode';

describe('parseInviteCode', () => {
  it('normalizes direct codes regardless of casing, spaces or hyphens', () => {
    expect(parseInviteCode('rush-10h0')).toBe('RUSH-10H0');
    expect(parseInviteCode('  RUSH 9x4b  ')).toBe('RUSH-9X4B');
    expect(parseInviteCode('rushaut1')).toBe('RUSH-AUT1');
  });

  it('prefixes bare 4-char suffixes with RUSH-', () => {
    expect(parseInviteCode('10h0')).toBe('RUSH-10H0');
    expect(parseInviteCode('clsh')).toBe('RUSH-CLSH');
  });

  it('extracts invite code from full URLs and pasted invitation messages', () => {
    expect(parseInviteCode('https://rushdefis.vercel.app/join/RUSH-10H0?utm=wa')).toBe(
      'RUSH-10H0',
    );
    expect(parseInviteCode('Rejoins notre marathon 10h avec le code rush-9x4b !')).toBe(
      'RUSH-9X4B',
    );
    expect(parseInviteCode('   ')).toBe('');
  });
});
