import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import CommunityViewControls from './CommunityViewControls';
import { useAppStore } from '../store/appStore';
import type { AllStats } from '../types';

const sampleStats: AllStats = {
  'Spring 2025': [{ user: 'Alice', pages: 10 }],
  'Summer 2025': [{ user: 'Alice', pages: 20 }],
  'Autumn 2025': [{ user: 'Bob', pages: 30 }],
  'Winter 2025': [{ user: 'Alice', pages: 40 }],
  'Spring 2026': [{ user: 'Carol', pages: 50 }],
  'Winter 2026': [{ user: 'Alice', pages: 60 }],
  'Fall 2024': [{ user: 'Dan', pages: 70 }],
};

describe('CommunityViewControls', () => {
  beforeEach(() => {
    useAppStore.setState({
      communityView: 'marathon',
      communityExcludedMarathons: new Set(),
      cardLanguage: 'en',
      cardJaNumberStyle: 'words',
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('starts in single-marathon mode and shows toggleable all-time filters', async () => {
    const { container } = render(<CommunityViewControls allStats={sampleStats} />);

    expect(screen.getByRole('radio', { name: 'Single marathon' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.queryByRole('group', { name: 'Marathons included in All time' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'All time' }));

    expect(useAppStore.getState().communityView).toBe('allTime');
    expect(screen.getByRole('group', { name: 'Marathons included in All time' })).toBeVisible();
    expect(screen.getAllByRole('checkbox')).toHaveLength(7);
    expect(screen.getAllByRole('checkbox').every((box) => (box as HTMLInputElement).checked)).toBe(
      true,
    );
    expect(screen.queryByRole('button', { name: '2025' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Autumns' }));
    expect(useAppStore.getState().communityExcludedMarathons).toEqual(
      new Set(['Spring 2025', 'Summer 2025', 'Winter 2025', 'Spring 2026', 'Winter 2026']),
    );
    expect(screen.getByRole('button', { name: 'Autumns' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Springs' }));
    expect(useAppStore.getState().communityExcludedMarathons).toEqual(
      new Set(['Summer 2025', 'Autumn 2025', 'Winter 2025', 'Winter 2026', 'Fall 2024']),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Last Year' }));
    expect(useAppStore.getState().communityExcludedMarathons).toEqual(
      new Set(['Spring 2025', 'Summer 2025', 'Fall 2024']),
    );

    const winter2025 = screen.getByRole('checkbox', { name: /Winter 2025/ });
    fireEvent.click(winter2025);
    expect(useAppStore.getState().communityExcludedMarathons.has('Winter 2025')).toBe(true);
    fireEvent.click(winter2025);
    expect(useAppStore.getState().communityExcludedMarathons.has('Winter 2025')).toBe(false);

    expect(await axe(container)).toHaveNoViolations();
  });
});
