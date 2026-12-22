import { describe, expect, it } from 'vitest';
import {
  cardCopy,
  formatCardNumber,
  formatHoursForCard,
  formatMarathonUiLabel,
  formatSeasonLabel,
} from './cardCopy';

describe('formatCardNumber', () => {
  it('formats exact English numbers', () => {
    expect(formatCardNumber(12905, 'en', 'words', false)).toBe('12,905');
  });

  it('formats rounded English numbers', () => {
    expect(formatCardNumber(12905, 'en', 'words', true)).toBe('12.9k');
    expect(formatCardNumber(1_500_000, 'en', 'words', true)).toBe('1.5M');
  });

  it('formats exact Japanese word-style numbers', () => {
    expect(formatCardNumber(12905, 'ja', 'words', false)).toBe('1万2905');
    expect(formatCardNumber(1500, 'ja', 'words', false)).toBe('1千500');
  });

  it('formats rounded Japanese numbers with 万/千', () => {
    expect(formatCardNumber(12905, 'ja', 'words', true)).toBe('1.3万');
    expect(formatCardNumber(1500, 'ja', 'words', true)).toBe('1.5千');
  });
});

describe('formatSeasonLabel', () => {
  it('formats English season labels', () => {
    expect(formatSeasonLabel('Winter', '2025', 'en')).toBe("WIN '25");
  });

  it('formats Japanese season labels', () => {
    expect(formatSeasonLabel('Summer', '2026', 'ja')).toBe('26年夏至');
  });
});

describe('formatHoursForCard', () => {
  it('keeps total hours by default', () => {
    expect(formatHoursForCard(73 + 1 / 60, 'en')).toBe('73h 1m');
    expect(formatHoursForCard(73 + 1 / 60, 'ja')).toBe('73時間1分');
    expect(formatHoursForCard(2.5, 'ja', 'numbers')).toBe('2:30');
  });

  it('expands into days, months, and years when requested', () => {
    expect(formatHoursForCard(73 + 1 / 60, 'en', 'words', 'calendar')).toBe('3d 1h 1m');
    expect(formatHoursForCard(73 + 1 / 60, 'ja', 'words', 'calendar')).toBe('3日1時間1分');
    expect(formatHoursForCard(900, 'en', 'words', 'calendar')).toBe('1mo 7d 12h');
    expect(formatHoursForCard(900, 'ja', 'numbers', 'calendar')).toBe('1か月7日12時間');
    expect(formatHoursForCard(9000, 'en', 'words', 'calendar')).toBe('1y 10d');
    expect(formatHoursForCard(9000, 'ja', 'words', 'calendar')).toBe('1年10日');
    expect(formatHoursForCard(0, 'en', 'words', 'calendar')).toBe('0m');
    expect(formatHoursForCard(0, 'ja', 'words', 'calendar')).toBe('0分');
  });
});

describe('formatMarathonUiLabel', () => {
  it('keeps English marathon names as-is', () => {
    expect(formatMarathonUiLabel('Summer 2025', 'en')).toBe('Summer 2025');
  });

  it('formats Japanese marathon names with year and term', () => {
    expect(formatMarathonUiLabel('Summer 2025', 'ja')).toBe('2025年夏至');
    expect(formatMarathonUiLabel('Autumn 2025', 'ja', 'numbers')).toBe('2025秋分');
  });
});

describe('cardCopy', () => {
  it('uses locale-specific static copy and formatted unit counts', () => {
    expect(cardCopy.en.tagline).toBe('WaniKani Reading Marathon');
    expect(cardCopy.ja.tagline).toBe('WaniKani 読書マラソン');
    expect(cardCopy.en.volumePages).toBe('COMB. PGS');
    expect(cardCopy.en.volumeChars).toBe('COMB. CHARS');
    expect(cardCopy.ja.volumePages).toBe('換算ページ');
    expect(cardCopy.ja.volumeChars).toBe('換算文字');
    expect(cardCopy.en.pagesUnit(1_250)).toBe('1,250 pgs');
    expect(cardCopy.ja.pagesUnit(1_250)).toBe('1千250ページ');
  });
});
