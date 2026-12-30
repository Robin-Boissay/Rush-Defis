import { describe, expect, it } from 'vitest';
import { getInitials } from './format';

describe('getInitials', () => {
  it('ignores leading punctuation like parentheses in display names', () => {
    expect(getInitials('Alex (Toi)')).toBe('AT');
    expect(getInitials('Élodie [Pro]')).toBe('ÉP');
    expect(getInitials('Lucas')).toBe('L');
    expect(getInitials('   ')).toBe('RD');
  });
});
