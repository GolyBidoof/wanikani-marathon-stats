import { describe, expect, it } from 'vitest';
import { isPersonAllowlisted, personIdForUsername } from './anonymization';

describe('anonymization helpers', () => {
  it('derives stable person IDs from usernames case-insensitively', () => {
    expect(personIdForUsername('Belerith')).toBe('p_41866cd2c20b4e9c');
    expect(personIdForUsername('  belerith ')).toBe('p_41866cd2c20b4e9c');
    expect(personIdForUsername('Hismena')).not.toBe(personIdForUsername('Belerith'));
  });

  it('rejects unknown person IDs from the allowlist', () => {
    expect(isPersonAllowlisted('')).toBe(false);
    expect(isPersonAllowlisted('not-a-person-id')).toBe(false);
  });
});
