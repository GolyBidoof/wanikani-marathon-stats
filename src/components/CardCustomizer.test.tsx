import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import CardCustomizer from './CardCustomizer';
import { StoreProvider } from '../hooks/StoreContext';
import { useAppStore } from '../store/appStore';
import type { AllStats } from '../types';

const sampleStats: AllStats = {
  'Winter 2025': [{ user: 'Alice', time: '01:00:00', pages: 10, characters: 100, sources: 1 }],
};

describe('CardCustomizer time display', () => {
  beforeEach(() => {
    useAppStore.setState({
      currentQuery: 'Alice',
      searchDraft: 'Alice',
      cardLanguage: 'en',
      cardJaNumberStyle: 'words',
      cardNicknameCase: 'normal',
      cardRoundNumbers: false,
      cardShowEmoji: true,
      cardTimeDisplay: 'hours',
      enabledSummaryMetrics: new Set(['pages', 'chars', 'sources']),
      enabledMetrics: new Set(['time']),
      volumeConversion: { enabled: false, displayAs: 'chars', charsPerPage: 500 },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('toggles between total hours and calendar units', async () => {
    const { container } = render(
      <StoreProvider allUsers={['Alice']}>
        <CardCustomizer
          allStats={sampleStats}
          allUsers={['Alice']}
          expanded
          onExpandedChange={() => {}}
        />
      </StoreProvider>,
    );

    expect(screen.getByRole('radio', { name: 'Total hours' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Days / months / years' }));

    expect(useAppStore.getState().cardTimeDisplay).toBe('calendar');
    expect(screen.getByRole('radio', { name: 'Days / months / years' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(await axe(container)).toHaveNoViolations();
  });
});
