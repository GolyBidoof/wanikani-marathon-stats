import { describe, expect, it } from 'vitest';
import {
  buildMultiChartSeries,
  computeCommunityTotals,
  computeCommunityTotalsForMarathons,
  computeUserTotals,
  findLatestUserBadge,
  findUserEntry,
  normalizeUsername,
  sortMarathonNames,
} from './statsQueries';
import type { AllStats } from '../types';

const sampleStats: AllStats = {
  'Winter 2025': [
    { user: 'Alice', time: '1:00', pages: 10, characters: 1000, sources: 2 },
    { user: 'Bob', time: '2:00', pages: 5, characters: 500, sources: 1 },
  ],
  'Summer 2025': [{ user: 'alice', time: '3:30', pages: 20, characters: 2000, sources: 3 }],
};

describe('normalizeUsername', () => {
  it('lowercases and trims usernames', () => {
    expect(normalizeUsername('  Alice  ')).toBe('alice');
  });
});

describe('findUserEntry', () => {
  it('matches usernames case-insensitively', () => {
    expect(findUserEntry(sampleStats, 'Winter 2025', 'alice')?.pages).toBe(10);
    expect(findUserEntry(sampleStats, 'Summer 2025', 'ALICE')?.pages).toBe(20);
  });

  it('returns undefined when no match exists', () => {
    expect(findUserEntry(sampleStats, 'Winter 2025', 'missing')).toBeUndefined();
  });
});

describe('computeCommunityTotals', () => {
  it('sums participant stats for a marathon', () => {
    const totals = computeCommunityTotals(sampleStats, 'Winter 2025');

    expect(totals.count).toBe(2);
    expect(totals.pages).toBe(15);
    expect(totals.chars).toBe(1500);
    expect(totals.sources).toBe(3);
    expect(totals.time).toBeCloseTo(3);
  });
});

describe('computeCommunityTotalsForMarathons', () => {
  it('sums selected marathons and counts unique readers only once', () => {
    const totals = computeCommunityTotalsForMarathons(sampleStats, ['Summer 2025', 'Winter 2025']);

    expect(totals.count).toBe(2);
    expect(totals.pages).toBe(35);
    expect(totals.chars).toBe(3500);
    expect(totals.sources).toBe(6);
    expect(totals.time).toBeCloseTo(6.5);
    expect(totals.history).toEqual(['Summer 2025', 'Winter 2025']);
  });

  it('limits totals and history to the selected subset', () => {
    const totals = computeCommunityTotalsForMarathons(sampleStats, ['Winter 2025']);

    expect(totals.count).toBe(2);
    expect(totals.pages).toBe(15);
    expect(totals.history).toEqual(['Winter 2025']);
  });
});

describe('computeUserTotals', () => {
  it('aggregates a user across marathons case-insensitively', () => {
    const totals = computeUserTotals(sampleStats, 'ALICE', {
      filterTotals: false,
      excludedMarathons: new Set(),
    });

    expect(totals.count).toBe(2);
    expect(totals.pages).toBe(30);
    expect(totals.chars).toBe(3000);
    expect(totals.history).toEqual(['Summer 2025', 'Winter 2025']);
  });

  it('respects excluded marathons when filtering totals', () => {
    const totals = computeUserTotals(sampleStats, 'Alice', {
      filterTotals: true,
      excludedMarathons: new Set(['Winter 2025']),
    });

    expect(totals.count).toBe(1);
    expect(totals.pages).toBe(20);
  });
});

describe('sortMarathonNames', () => {
  it('sorts by metric value when in metric mode', () => {
    const sorted = sortMarathonNames(['Winter 2025', 'Summer 2025'], {
      sortMode: 'metric',
      sortMetric: 'pages',
      manualOrder: [],
      allStats: sampleStats,
      username: 'Alice',
    });

    expect(sorted[0]).toBe('Summer 2025');
  });
});

describe('buildMultiChartSeries', () => {
  it('localizes marathon labels and metric names for the chart language', () => {
    const series = buildMultiChartSeries(sampleStats, ['pages'], {
      username: 'Alice',
      filterTotals: false,
      excludedMarathons: new Set(),
      accentColor: '#ff00aa',
      normalized: false,
      language: 'ja',
    });

    expect(series.labels).toEqual(['2025年夏至', '2025年冬至']);
    expect(series.datasets[0]?.label).toBe('ページ数');
    expect(series.language).toBe('ja');
  });

  it('restricts the community chart to the selected all-time marathons', () => {
    const series = buildMultiChartSeries(sampleStats, ['pages'], {
      username: '',
      filterTotals: false,
      excludedMarathons: new Set(),
      includedCommunityMarathons: new Set(['Winter 2025']),
      accentColor: '#ff00aa',
      normalized: false,
      language: 'en',
      timeDisplay: 'calendar',
    });

    expect(series.labels).toEqual(['Winter 2025']);
    expect(series.datasets[0]?.rawValues).toEqual([15]);
    expect(series.timeDisplay).toBe('calendar');
  });
});

describe('findLatestUserBadge', () => {
  const badgeStats: AllStats = {
    'Winter 2025': [{ user: 'Alice', emoji: ':eyes:', pages: 10 }],
    'Summer 2025': [{ user: 'Alice', pages: 20 }],
    'Autumn 2026': [{ user: 'Alice', emojiImage: 'badges/trunky_rolling.gif', pages: 30 }],
  };

  it('uses the most recent badge a reader declared', () => {
    expect(findLatestUserBadge(badgeStats, 'Alice')).toEqual({
      emoji: undefined,
      emojiImage: 'badges/trunky_rolling.gif',
    });
  });

  it('falls back to an earlier marathon when the latest has no badge', () => {
    const stats: AllStats = {
      'Winter 2025': [{ user: 'Alice', emoji: ':ram:', pages: 10 }],
      'Summer 2025': [{ user: 'Alice', pages: 20 }],
    };
    expect(findLatestUserBadge(stats, 'Alice')).toEqual({ emoji: ':ram:', emojiImage: undefined });
  });

  it('is empty for readers without a badge or without a name', () => {
    expect(findLatestUserBadge(badgeStats, 'Bob')).toBeUndefined();
    expect(findLatestUserBadge(badgeStats, '')).toBeUndefined();
  });
});
