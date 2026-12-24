import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReadingBreakdown from './ReadingBreakdown';

const fixtureState = vi.hoisted(() => {
  const zeroMetrics = { time: 0, pages: 0, characters: 0, sources: 0 };
  const zeroShares = { time: 0, pages: 0, characters: 0, sources: 0 };
  const titleMetrics = { time: 1000, pages: 100, characters: null, sources: 3 };
  const titleShares = { time: 100, pages: 100, characters: null, sources: 100 };

  const buildFixture = ({
    mode,
    title,
    readers,
    hiddenCount,
  }: {
    mode: 'marathon' | 'allTime';
    title: string;
    readers: Array<{
      user: string;
      metrics: typeof titleMetrics;
      marathonNames: string[];
    }>;
    hiddenCount: number;
  }) => ({
    username: mode === 'allTime' ? 'All time' : 'Winter 2026',
    totals: titleMetrics,
    reportedTotals: titleMetrics,
    notAccountedFor: { time: null, pages: null, characters: null, sources: null },
    defaultMetric: 'time',
    hasData: true,
    categories: [
      {
        key: 'manga_and_comics',
        totals: titleMetrics,
        shares: titleShares,
        color: '#F72585',
        subcategories: [
          {
            key: 'manga',
            metrics: titleMetrics,
            shares: titleShares,
            color: '#F72585',
            titles: [
              {
                titleJa: title,
                titleEn: title,
                readerCount: readers.length + hiddenCount,
                readers: readers.map((reader) => ({
                  ...reader,
                  volumeCount: 1,
                  volumeLabels: ['1'],
                })),
                hiddenReaderCount: hiddenCount,
                hiddenReaderMetrics: {
                  time: 100 * hiddenCount,
                  pages: 10 * hiddenCount,
                  characters: null,
                  sources: hiddenCount,
                },
                hiddenReaderVolumeLabels: ['2'],
                marathonNames: mode === 'allTime' ? ['Summer 2024', 'Winter 2026'] : [],
                marathonVolumeLabels:
                  mode === 'allTime' ? { 'Summer 2024': ['1'], 'Winter 2026': ['2'] } : {},
                volumeCount: 2,
                volumeLabels: ['1', '2'],
                metrics: titleMetrics,
                shares: titleShares,
                volumes: [],
              },
            ],
          },
        ],
      },
      {
        key: 'prose',
        totals: zeroMetrics,
        shares: zeroShares,
        color: '#A78BFA',
        subcategories: [],
      },
      {
        key: 'video_games_and_visual_novels',
        totals: zeroMetrics,
        shares: zeroShares,
        color: '#4CC9F0',
        subcategories: [],
      },
      {
        key: 'others',
        totals: zeroMetrics,
        shares: zeroShares,
        color: '#FFD166',
        subcategories: [],
      },
    ],
  });

  const namedReader = (user: string, marathonNames: string[] = []) => ({
    user,
    metrics:
      user === 'Alice'
        ? { time: 600, pages: 60, characters: null, sources: 1 }
        : { time: 300, pages: 90, characters: null, sources: 1 },
    marathonNames,
  });

  return {
    fixture: buildFixture({
      mode: 'marathon',
      title: 'テスト漫画',
      readers: [namedReader('Alice'), namedReader('Bob')],
      hiddenCount: 1,
    }),
    allTimeFixture: buildFixture({
      mode: 'allTime',
      title: 'テスト漫画',
      readers: [namedReader('Alice', ['Summer 2024']), namedReader('Bob', ['Winter 2026'])],
      hiddenCount: 2,
    }),
  };
});

vi.mock('../hooks/useReadingBreakdownChart', () => ({
  useReadingBreakdownChart: () => ({
    containerRef: { current: null },
    canvasRef: { current: null },
  }),
}));

vi.mock('../utils/readingBreakdown', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/readingBreakdown')>();
  return {
    ...actual,
    getMarathonReadingBreakdown: () => fixtureState.fixture,
    getAllTimeReadingBreakdown: () => fixtureState.allTimeFixture,
  };
});

describe('ReadingBreakdown anonymized reader drilldown', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows named allowlisted readers and aggregates hidden readers into an …and x more row', () => {
    render(<ReadingBreakdown mode="marathon" marathonName="Winter 2026" />);
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));

    const titleRow = within(table)
      .getByRole('rowheader', { name: /テスト漫画/ })
      .closest('tr') as HTMLElement;
    fireEvent.click(within(titleRow).getByRole('button', { name: 'テスト漫画' }));

    const readerRows = Array.from(
      table.querySelectorAll('.reading-breakdown-reader-detail-row'),
    ) as HTMLElement[];
    expect(readerRows).toHaveLength(3);
    expect(readerRows[0]).toHaveTextContent('Alice');
    expect(within(readerRows[0]).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringContaining('user=Alice'),
    );
    expect(readerRows[1]).toHaveTextContent('Bob');
    expect(readerRows[2]).toHaveTextContent('…and 1 more!');
    expect([...readerRows[2].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '00:01:40',
      '10 pages',
      '',
      '1 source',
      '',
    ]);
    expect(readerRows[2]).toHaveClass('reading-breakdown-reader-detail-row--aggregate');
  });

  it('highlights hidden-reader volumes without listing volume numbers in the aggregate row', () => {
    render(<ReadingBreakdown mode="marathon" marathonName="Winter 2026" />);
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    const titleRow = within(table)
      .getByRole('rowheader', { name: /テスト漫画/ })
      .closest('tr') as HTMLElement;
    fireEvent.click(within(titleRow).getByRole('button', { name: 'テスト漫画' }));

    const aggregateRow = table.querySelector(
      '.reading-breakdown-reader-detail-row--aggregate',
    ) as HTMLElement;
    expect(aggregateRow).not.toBeNull();
    expect(aggregateRow).not.toHaveTextContent(/Vol\./);
    const popover = titleRow.querySelector('.reading-breakdown-volume-popover') as HTMLElement;
    expect(popover).toBeVisible();
    const activePills = () =>
      [...popover.querySelectorAll('.reading-breakdown-volume-pill.is-active')].map(
        (pill) => pill.textContent,
      );
    expect(activePills()).toEqual([]);

    const aggregateButton = within(aggregateRow).getByRole('button', {
      name: /…and 1 more!/,
    });
    fireEvent.mouseEnter(aggregateButton);
    expect(aggregateRow).toHaveClass('is-active');
    expect(activePills()).toEqual(['2']);
    fireEvent.mouseLeave(aggregateButton);
    expect(aggregateRow).not.toHaveClass('is-active');
    expect(activePills()).toEqual([]);

    fireEvent.focus(aggregateButton);
    expect(activePills()).toEqual(['2']);
    fireEvent.blur(aggregateButton);
    expect(activePills()).toEqual([]);
  });

  it('re-sorts named reader drilldown rows when the metric changes', () => {
    render(<ReadingBreakdown mode="marathon" marathonName="Winter 2026" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    const titleRow = within(table)
      .getByRole('rowheader', { name: /テスト漫画/ })
      .closest('tr') as HTMLElement;
    fireEvent.click(within(titleRow).getByRole('button', { name: 'テスト漫画' }));

    const readerNames = () =>
      Array.from(table.querySelectorAll('.reading-breakdown-reader-detail-row')).map(
        (row) => row.querySelector('.reading-breakdown-reader-name')?.textContent,
      );
    expect(readerNames()).toEqual(['Alice', 'Bob', '…and 1 more!']);

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(readerNames()).toEqual(['Bob', 'Alice', '…and 1 more!']);
  });

  it('highlights named readers by season without exposing hidden reader identities', () => {
    render(
      <ReadingBreakdown mode="allTime" allTimeMarathonNames={['Summer 2024', 'Winter 2026']} />,
    );
    const table = screen.getByRole('table', {
      name: /All-time reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));

    const titleRow = within(table)
      .getByRole('rowheader', { name: /テスト漫画/ })
      .closest('tr') as HTMLElement;
    const summerButton = within(titleRow).getByRole('button', {
      name: 'Highlight readers who read in Summer 2024',
    });
    const winterButton = within(titleRow).getByRole('button', {
      name: 'Highlight readers who read in Winter 2026',
    });
    expect(summerButton).toHaveTextContent("SUM '24");
    expect(winterButton).toHaveTextContent("WIN '26");
    fireEvent.click(within(titleRow).getByRole('button', { name: 'テスト漫画' }));

    const readerRows = Array.from(
      table.querySelectorAll('.reading-breakdown-reader-detail-row'),
    ) as HTMLElement[];
    expect(readerRows).toHaveLength(3);
    expect(readerRows[2]).toHaveTextContent('…and 2 more!');

    const popover = titleRow.querySelector('.reading-breakdown-volume-popover') as HTMLElement;
    const activePills = () =>
      [...popover.querySelectorAll('.reading-breakdown-volume-pill.is-active')].map(
        (pill) => pill.textContent,
      );
    expect(activePills()).toEqual([]);

    fireEvent.click(summerButton);
    expect(summerButton).toHaveAttribute('aria-pressed', 'true');
    expect(readerRows[0]).toHaveClass('is-season-match');
    expect(readerRows[1]).toHaveClass('is-season-dimmed');
    expect(activePills()).toEqual(['1']);

    fireEvent.click(winterButton);
    expect(summerButton).toHaveAttribute('aria-pressed', 'false');
    expect(winterButton).toHaveAttribute('aria-pressed', 'true');
    expect(readerRows[0]).toHaveClass('is-season-dimmed');
    expect(readerRows[1]).toHaveClass('is-season-match');
    expect(activePills()).toEqual(['2']);
  });
});
