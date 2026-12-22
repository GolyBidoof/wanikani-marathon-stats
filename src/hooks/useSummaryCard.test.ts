import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useSummaryCardVisibility, useSummaryDrawContext } from './useSummaryCard';
import { useAppStore } from '../store/appStore';
import type { AllStats } from '../types';

const sampleStats: AllStats = {
  'Summer 2025': [{ user: 'Alice', time: '01:00:00', pages: 10, characters: 1000, sources: 1 }],
  'Winter 2025': [
    { user: 'alice', time: '02:00:00', pages: 20, characters: 2000, sources: 2 },
    { user: 'Bob', time: '01:00:00', pages: 5, characters: 0, sources: 0 },
  ],
  'Winter 2026': [{ user: 'Alice', time: '03:00:00', pages: 30, characters: 3000, sources: 3 }],
};

describe('community summary card hooks', () => {
  beforeEach(() => {
    useAppStore.setState({
      currentBg: 'winter2026.gif',
      currentQuery: '',
      searchDraft: '',
      communityView: 'marathon',
      communityExcludedMarathons: new Set(),
      excludedMarathons: new Set(),
      filterTotals: false,
      cardLanguage: 'en',
      cardJaNumberStyle: 'words',
      enabledMetrics: new Set(['time']),
      userMetricsOrder: ['time', 'pages', 'chars', 'sources'],
      enabledSummaryMetrics: new Set(['pages', 'chars', 'sources']),
      summaryMetricsOrder: ['avgTime', 'pages', 'chars', 'sources'],
      showHistory: true,
      volumeConversion: { enabled: false, displayAs: 'chars', charsPerPage: 500 },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('keeps the single-marathon community view as the default', () => {
    const { result } = renderHook(() =>
      useSummaryDrawContext('community', sampleStats, ['Alice', 'Bob']),
    );

    expect(result.current.isCommunityAllTime).toBe(false);
    expect(result.current.state.name).toBe('Winter 2026');
    expect(result.current.state.count).toBe(1);
    expect(result.current.state.pages).toBe(30);
    expect(result.current.state.history).toEqual(['Winter 2026']);
  });

  it('aggregates selected all-time marathons with unique participants', () => {
    useAppStore.setState({
      communityView: 'allTime',
      communityExcludedMarathons: new Set(['Winter 2025']),
    });

    const { result } = renderHook(() =>
      useSummaryDrawContext('community', sampleStats, ['Alice', 'Bob']),
    );

    expect(result.current.isCommunityAllTime).toBe(true);
    expect(result.current.state).toMatchObject({
      name: 'MANUAL',
      count: 1,
      pages: 40,
      chars: 4000,
      sources: 4,
      history: ['Winter 2026', 'Summer 2025'],
    });
    expect(result.current.excludedMarathons).toEqual(new Set(['Winter 2025']));
  });

  it('updates the all-time card title to match a complete season selection', () => {
    useAppStore.setState({
      communityView: 'allTime',
      communityExcludedMarathons: new Set(['Summer 2025']),
    });

    const { result } = renderHook(() =>
      useSummaryDrawContext('community', sampleStats, ['Alice', 'Bob']),
    );

    expect(result.current.state.name).toBe('WINTERS');
  });

  it('hides the all-time card when no marathons are selected', () => {
    useAppStore.setState({
      communityView: 'allTime',
      communityExcludedMarathons: new Set(['Summer 2025', 'Winter 2025', 'Winter 2026']),
    });

    const { result } = renderHook(() => useSummaryCardVisibility(sampleStats, ['Alice', 'Bob']));

    expect(result.current.isCardHidden).toBe(true);
  });
});
