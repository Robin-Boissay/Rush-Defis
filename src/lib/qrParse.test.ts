import { describe, expect, it } from 'vitest';
import { extractFriendCodeFromQr, extractSessionCodeFromQr } from './qrParse';

describe('extractSessionCodeFromQr', () => {
  it('extrait et normalise un code brut ou legacy RUSH-', () => {
    expect(extractSessionCodeFromQr('10H0')).toBe('10H0');
    expect(extractSessionCodeFromQr('  10h0  ')).toBe('10H0');
    expect(extractSessionCodeFromQr('RUSH-10H0')).toBe('10H0');
    expect(extractSessionCodeFromQr('rush 9x4b')).toBe('9X4B');
    expect(extractSessionCodeFromQr('rushaut1')).toBe('AUT1');
  });

  it('extrait un code depuis une URL complète ou relative /join/<CODE>', () => {
    expect(extractSessionCodeFromQr('https://rushdefis.app/join/10H0')).toBe('10H0');
    expect(extractSessionCodeFromQr('https://rushdefis.vercel.app/join/RUSH-10H0?ref=qr')).toBe(
      '10H0',
    );
    expect(extractSessionCodeFromQr('http://localhost:5173/join/clsh')).toBe('CLSH');
    expect(extractSessionCodeFromQr('/join/9x4b')).toBe('9X4B');
  });

  it('extrait un code depuis un message de partage collé', () => {
    expect(extractSessionCodeFromQr('Rejoins ma session RushDéfis avec le code 9x4b !')).toBe(
      '9X4B',
    );
    expect(extractSessionCodeFromQr('Go marathon avec le code RUSH-10H0')).toBe('10H0');
  });

  it('rejette les chaînes vides, codes trop courts/longs et QR non-session', () => {
    expect(extractSessionCodeFromQr('')).toBeNull();
    expect(extractSessionCodeFromQr('   ')).toBeNull();
    expect(extractSessionCodeFromQr('AB')).toBeNull();
    expect(extractSessionCodeFromQr('ABCDEFGHIJ')).toBeNull();
    expect(extractSessionCodeFromQr('CHLOE#5590')).toBeNull();
    expect(extractSessionCodeFromQr('https://rushdefis.app/friends?add=CHLOE%235590')).toBeNull();
    expect(extractSessionCodeFromQr('https://example.com')).toBeNull();
    expect(extractSessionCodeFromQr('https://example.com/join/')).toBeNull();
    expect(extractSessionCodeFromQr('WIFI:S:Maison;P:secret;;')).toBeNull();
  });
});

describe('extractFriendCodeFromQr', () => {
  it('extrait et normalise un Code Ami direct', () => {
    expect(extractFriendCodeFromQr('ALEX#4821')).toBe('ALEX#4821');
    expect(extractFriendCodeFromQr('  chloe#5590  ')).toBe('CHLOE#5590');
    expect(extractFriendCodeFromQr('CHLOE%235590')).toBe('CHLOE#5590');
    expect(extractFriendCodeFromQr('LUCAS#0001')).toBe('LUCAS#0001');
  });

  it('extrait un Code Ami depuis une URL /friends?add=... encodée ou non', () => {
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?add=CHLOE%235590')).toBe(
      'CHLOE#5590',
    );
    expect(extractFriendCodeFromQr('/friends?add=CHLOE%235590')).toBe('CHLOE#5590');
    expect(extractFriendCodeFromQr('friends?add=alex%234821')).toBe('ALEX#4821');
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?ref=qr&add=EMMA%237732')).toBe(
      'EMMA#7732',
    );
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?add=CHLOE%25235590')).toBe(
      'CHLOE#5590',
    );
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?add=CHLOE#5590')).toBe(
      'CHLOE#5590',
    );
  });

  it('extrait un Code Ami depuis un message texte de partage', () => {
    expect(extractFriendCodeFromQr('Ajoute-moi sur RushDéfis avec mon code ami : ALEX#4821')).toBe(
      'ALEX#4821',
    );
    expect(extractFriendCodeFromQr('Salut ! https://rushdefis.app/friends?add=HUGO%233310')).toBe(
      'HUGO#3310',
    );
  });

  it('rejette les formats invalides, encodages cassés et QR non-ami', () => {
    expect(extractFriendCodeFromQr('')).toBeNull();
    expect(extractFriendCodeFromQr('   ')).toBeNull();
    expect(extractFriendCodeFromQr('10H0')).toBeNull();
    expect(extractFriendCodeFromQr('A#1234')).toBeNull();
    expect(extractFriendCodeFromQr('#1234')).toBeNull();
    expect(extractFriendCodeFromQr('ALEX#123')).toBeNull();
    expect(extractFriendCodeFromQr('ALEX#12345')).toBeNull();
    expect(extractFriendCodeFromQr('ALEX#ABCD')).toBeNull();
    expect(extractFriendCodeFromQr('https://rushdefis.app/join/10H0')).toBeNull();
    expect(extractFriendCodeFromQr('https://example.com/page#1234')).toBeNull();
    expect(extractFriendCodeFromQr('Visite https://example.com/page#1234')).toBeNull();
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?add=INVALID')).toBeNull();
    expect(extractFriendCodeFromQr('https://rushdefis.app/friends?add=%E0%A4%A')).toBeNull();
  });
});
