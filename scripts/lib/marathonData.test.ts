import { describe, expect, it } from 'vitest';
import {
  buildUsersList,
  normalizeThreadUrl,
  renameUserInStats,
  validateMarathonName,
} from './marathonData.ts';

describe('buildUsersList', () => {
  it('drops stale aliases while preserving preferred casing for active names', () => {
    const users = buildUsersList(
      {
        'Winter 2025': [{ user: 'catslikerock' }],
        'Spring 2026': [{ user: 'alice' }],
      },
      ['mycatslikerock', 'ALICE'],
    );

    expect(users).toEqual(['ALICE', 'catslikerock']);
  });
});

describe('renameUserInStats', () => {
  it('renames matching participants across marathons without mutating the input', () => {
    const stats = {
      'Winter 2025': [{ user: 'old_name', pages: 10 }],
      'Spring 2026': [{ user: 'Alice', pages: 20 }],
    };

    const result = renameUserInStats(stats, 'OLD_NAME', 'New_Name');

    expect(result.replacements).toBe(1);
    expect(result.allStats['Winter 2025'][0]).toEqual({ user: 'New_Name', pages: 10 });
    expect(stats['Winter 2025'][0].user).toBe('old_name');
  });

  it('rejects a rename when the target name already exists in the same marathon', () => {
    const stats = { 'Winter 2025': [{ user: 'old_name' }, { user: 'New_Name' }] };
    expect(() => renameUserInStats(stats, 'old_name', 'New_Name')).toThrow(/already includes/);
  });

  it('throws when the old name is missing', () => {
    expect(() => renameUserInStats({ 'Winter 2025': [{ user: 'Alice' }] }, 'Bob', 'Carol')).toThrow(
      /No participant named/,
    );
  });
});

describe('normalizeThreadUrl', () => {
  it('removes post numbers, queries, and hashes while preserving the thread path', () => {
    expect(
      normalizeThreadUrl(
        'https://community.wanikani.com/t/2026-winter-solstice-24-hour-readathon-%E5%86%AC%E8%87%B3/76866/321?u=golybidoof#reply',
      ),
    ).toBe(
      'https://community.wanikani.com/t/2026-winter-solstice-24-hour-readathon-%E5%86%AC%E8%87%B3/76866',
    );
    expect(normalizeThreadUrl('https://community.wanikani.com/t/66274/438/')).toBe(
      'https://community.wanikani.com/t/66274',
    );
  });
});

describe('validateMarathonName', () => {
  it('accepts season + year names and rejects malformed ones', () => {
    expect(() => validateMarathonName('Spring 2027')).not.toThrow();
    expect(() => validateMarathonName('Autumn 2026')).not.toThrow();
    expect(() => validateMarathonName('spring 2027')).toThrow(/Marathon name/);
  });
});
