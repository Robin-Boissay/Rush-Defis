import { describe, expect, it } from 'vitest';
import { parseInviteCode } from './inviteCode';

describe('parseInviteCode', () => {
  it('normalizes bare short codes regardless of casing or surrounding spaces', () => {
    expect(parseInviteCode('10h0')).toBe('10H0');
    expect(parseInviteCode('  clsh  ')).toBe('CLSH');
  });

  it('strips legacy RUSH- prefixes regardless of casing, spaces or hyphens', () => {
    expect(parseInviteCode('rush-10h0')).toBe('10H0');
    expect(parseInviteCode('  RUSH 9x4b  ')).toBe('9X4B');
    expect(parseInviteCode('rushaut1')).toBe('AUT1');
  });

  it('extracts invite code from full URLs and pasted invitation messages', () => {
    expect(parseInviteCode('https://rushdefis.vercel.app/join/10H0?utm=wa')).toBe('10H0');
    expect(parseInviteCode('https://rushdefis.vercel.app/join/RUSH-10H0?utm=wa')).toBe('10H0');
    expect(parseInviteCode('Rejoins notre marathon 10h avec le code rush-9x4b !')).toBe('9X4B');
    expect(parseInviteCode('Rejoins ma session RushDefis avec le code 9x4b !')).toBe('9X4B');
    expect(parseInviteCode('   ')).toBe('');
  });
});
