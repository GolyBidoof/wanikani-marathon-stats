import { cleanup, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import IndividualCards from './IndividualCards';
import { StoreProvider } from '../hooks/StoreContext';
import { useAppStore } from '../store/appStore';
import type { AllStats } from '../types';

const sampleStats: AllStats = {
  'Winter 2025': [{ user: 'Alice', time: '73:01:00', pages: 100, characters: 2000, sources: 3 }],
};

describe('IndividualCards time display', () => {
  beforeEach(() => {
    useAppStore.setState({
      currentQuery: 'Alice',
      searchDraft: 'Alice',
      cardLanguage: 'en',
      cardJaNumberStyle: 'words',
      cardTimeDisplay: 'calendar',
      cardNicknameCase: 'normal',
      cardRoundNumbers: false,
      volumeConversion: { enabled: false, displayAs: 'chars', charsPerPage: 500 },
      enabledSummaryMetrics: new Set(['pages', 'chars', 'sources']),
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('formats per-marathon times with calendar units', async () => {
    const { container } = render(
      <StoreProvider allUsers={['Alice']}>
        <IndividualCards allStats={sampleStats} allUsers={['Alice']} />
      </StoreProvider>,
    );

    expect(await screen.findByText('3d 1h 1m')).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});
