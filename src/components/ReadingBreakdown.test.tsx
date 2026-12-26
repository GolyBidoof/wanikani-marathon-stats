import { act, render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { axe } from 'jest-axe';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReadingBreakdown from './ReadingBreakdown';
import i18n from '../i18n';

type HighlightArg = {
  parentSliceId: string;
  label: string;
  value: number;
  valueText: string;
  percentText: string;
  startFraction: number;
  spanFraction: number;
};

type SliceArg = {
  id: string;
  label: string;
  value: number;
  valueText: string;
  percentText: string;
};

type ChartHookArgs = {
  highlight?: HighlightArg | null;
  enabled?: boolean;
  showCallouts?: boolean;
  slices?: SliceArg[];
  onSliceClick?: (sliceId: string) => void;
};

const chartHook = vi.hoisted(() => ({ calls: [] as ChartHookArgs[] }));

vi.mock('../hooks/useReadingBreakdownChart', () => ({
  useReadingBreakdownChart: (args: ChartHookArgs) => {
    chartHook.calls.push(args);
    return {
      containerRef: { current: null },
      canvasRef: { current: null },
    };
  },
}));

vi.mock('../utils/anonymization', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/anonymization')>();
  return { ...actual, isPersonAllowlisted: () => true };
});

function lastHighlight(): HighlightArg | null {
  return chartHook.calls[chartHook.calls.length - 1]?.highlight ?? null;
}

function lastSlices(): SliceArg[] {
  return chartHook.calls[chartHook.calls.length - 1]?.slices ?? [];
}

function rowFor(table: HTMLElement, name: string | RegExp): HTMLElement {
  return within(table).getByRole('rowheader', { name }).closest('tr') as HTMLElement;
}

describe('ReadingBreakdown', () => {
  afterEach(async () => {
    cleanup();
    chartHook.calls.length = 0;
    await i18n.changeLanguage('en');
  });

  it('shows only active profile categories, metric controls, chart labels, collapsible subcategories and Japanese titles', async () => {
    const { container } = render(<ReadingBreakdown username="Belerith" />);

    expect(screen.getByRole('heading', { name: 'Reading breakdown' })).toBeInTheDocument();

    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    expect(within(metricGroup).getByRole('button', { name: 'Time' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(metricGroup).getByRole('button', { name: 'Pages' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(within(metricGroup).getByRole('button', { name: 'Characters' })).toBeInTheDocument();
    expect(within(metricGroup).getByRole('button', { name: 'Sources' })).toBeInTheDocument();

    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    expect(within(legend).getByText('Prose')).toBeInTheDocument();
    expect(within(legend).queryByText('Manga & comics')).toBeNull();
    expect(within(legend).queryByText('Video games & visual novels')).toBeNull();
    expect(within(legend).queryByText('Others')).toBeNull();
    expect(within(legend).getByText('04:04:00 · 100.0%')).toBeInTheDocument();
    expect(within(legend).queryByText('00:00:00 · 0.0%')).toBeNull();

    expect(
      screen.getByRole('img', {
        name: /Belerith.*reading breakdown by subcategory \(Time\)/i,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Prose — Light novel: 02:01:00 \(49\.6%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Novel: 01:36:00 \(39\.3%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 00:27:00 \(11\.1%\)/)).toBeInTheDocument();

    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for Belerith/i,
    });
    expect(within(table).getByRole('columnheader', { name: 'Time share' })).toBeInTheDocument();
    expect(within(table).queryByRole('rowheader', { name: 'Manga & comics' })).toBeNull();
    expect(
      within(table).queryByRole('rowheader', { name: 'Video games & visual novels' }),
    ).toBeNull();
    expect(within(table).queryByRole('rowheader', { name: 'Others' })).toBeNull();
    const proseRow = rowFor(table, /^Prose\b/);
    expect(within(proseRow).getByText('04:04:00')).toBeVisible();
    expect(within(proseRow).getByText('143 pages')).toBeVisible();
    expect(proseRow.querySelectorAll('td')[2]).toBeEmptyDOMElement();
    expect(within(proseRow).getByText('3 sources')).toBeVisible();
    expect(within(proseRow).getByText('100.0%')).toBeVisible();

    const proseToggle = within(table).getByRole('button', { name: /Prose/ });
    expect(proseToggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(table).queryByRole('rowheader', { name: 'Light novel' })).toBeNull();

    fireEvent.click(proseToggle);
    expect(proseToggle).toHaveAttribute('aria-expanded', 'true');

    const lightNovelRow = rowFor(table, 'Light novel');
    expect(lightNovelRow).toBeVisible();
    expect(within(lightNovelRow).getByText('02:01:00')).toBeVisible();
    expect(within(lightNovelRow).getByText('89 pages')).toBeVisible();
    expect(within(lightNovelRow).getByText('1 source')).toBeVisible();
    expect(within(lightNovelRow).getByText('49.6%')).toBeVisible();
    expect(rowFor(table, 'Novel')).toBeVisible();
    expect(rowFor(table, 'Nonfiction')).toBeVisible();

    const lightNovelTitleRow = rowFor(table, /^狼と香辛料/);
    expect(lightNovelTitleRow).toBeVisible();
    expect(within(lightNovelTitleRow).getByText('Vol. 24')).toBeVisible();
    expect(within(lightNovelTitleRow).getByText('02:01:00')).toBeVisible();
    expect(within(lightNovelTitleRow).getByText('89 pages')).toBeVisible();
    expect(within(lightNovelTitleRow).getByText('49.6%')).toBeVisible();
    expect(within(lightNovelTitleRow).queryByText('1 source')).toBeNull();
    expect(rowFor(table, '団十郎切腹事件')).toBeVisible();
    expect(rowFor(table, 'あなたの絵に物語性を与える方法')).toBeVisible();

    expect(await axe(container)).toHaveNoViolations();

    fireEvent.click(proseToggle);
    expect(proseToggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(table).queryByRole('rowheader', { name: 'Light novel' })).toBeNull();

    const totalRow = rowFor(table, 'Total');
    expect(within(totalRow).getByText('04:04:00')).toBeVisible();
    expect(within(totalRow).getByText('143 pages')).toBeVisible();
    expect(within(totalRow).getByText('3 sources')).toBeVisible();
    expect(within(totalRow).getByText('100.0%')).toBeVisible();
  });

  it('filters chart percentages and table shares by pages, characters and sources', async () => {
    const { container } = render(<ReadingBreakdown username="Belerith" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for Belerith/i,
    });

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(within(metricGroup).getByRole('button', { name: 'Pages' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(legend).getByText('143 pages · 100.0%')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Belerith.*reading breakdown by subcategory \(Pages\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Prose — Light novel: 89 pages \(62\.2%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Novel: 42 pages \(29\.4%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 12 pages \(8\.4%\)/)).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Pages share' })).toBeInTheDocument();
    const proseRow = rowFor(table, /^Prose\b/);
    expect(within(proseRow).getByText('143 pages')).toBeVisible();
    expect(within(proseRow).getByText('100.0%')).toBeVisible();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Characters' }));
    expect(screen.queryByRole('img')).toBeNull();
    expect(
      screen.getByText('Characters data is unavailable for Belerith in Winter 2026.'),
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('columnheader', { name: 'Characters share' }),
    ).toBeInTheDocument();
    expect(within(legend).getByText('—')).toBeInTheDocument();
    expect(within(legend).queryByText('0 characters')).toBeNull();
    const charactersTotalRow = rowFor(table, 'Total');
    expect(charactersTotalRow.querySelectorAll('td')[2]).toBeEmptyDOMElement();
    expect(charactersTotalRow.querySelectorAll('td')[4]).toBeEmptyDOMElement();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Sources' }));
    expect(within(legend).getByText('3 sources · 100.0%')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Belerith.*reading breakdown by subcategory \(Sources\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Prose — Light novel: 1 source \(33\.3%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Novel: 1 source \(33\.3%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 1 source \(33\.3%\)/)).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Sources share' })).toBeInTheDocument();
    const totalRow = rowFor(table, 'Total');
    expect(within(totalRow).getByText('3 sources')).toBeVisible();
    expect(within(totalRow).getByText('100.0%')).toBeVisible();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows titles and metric-specific subcategory splits for a partially reported reader', async () => {
    render(<ReadingBreakdown username="pocketcat" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for pocketcat/i,
    });

    expect(within(legend).getByText('03:50:00 · 100.0%')).toBeInTheDocument();
    expect(screen.getByText(/Prose — Unspecified split: 03:50:00 \(100\.0%\)/)).toBeInTheDocument();

    const proseToggle = within(table).getByRole('button', { name: /Prose/ });
    fireEvent.click(proseToggle);

    const novelRow = rowFor(table, 'Novel');
    expect(within(novelRow).getByText('151 pages')).toBeVisible();
    expect(within(novelRow).getByText('1 source')).toBeVisible();
    expect(novelRow.querySelectorAll('td')[0]).toBeEmptyDOMElement();
    expect(novelRow.querySelectorAll('td')[2]).toBeEmptyDOMElement();
    expect(novelRow.querySelectorAll('td')[4]).toBeEmptyDOMElement();
    const nonfictionRow = rowFor(table, 'Nonfiction');
    expect(within(nonfictionRow).getByText('7 pages')).toBeVisible();
    expect(within(nonfictionRow).getByText('2 sources')).toBeVisible();
    const unspecifiedRow = rowFor(table, 'Unspecified split');
    expect(within(unspecifiedRow).getByText('03:50:00')).toBeVisible();
    expect(within(unspecifiedRow).getByText('100.0%')).toBeVisible();

    const novelTitleRow = rowFor(table, '愚かな薔薇');
    expect(novelTitleRow).toBeVisible();
    expect(within(novelTitleRow).getByText('151 pages')).toBeVisible();
    expect(within(novelTitleRow).queryByText('1 source')).toBeNull();
    expect(rowFor(table, '妻のこと')).toBeVisible();
    expect(rowFor(table, 'お茶好き小話')).toBeVisible();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(within(legend).getByText('158 pages · 100.0%')).toBeInTheDocument();
    expect(screen.getByText(/Prose — Novel: 151 pages \(95\.6%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 7 pages \(4\.4%\)/)).toBeInTheDocument();
    expect(screen.queryByText(/Prose — Unspecified split/)).toBeNull();
    expect(within(rowFor(table, 'Novel')).getByText('95.6%')).toBeVisible();
    expect(within(rowFor(table, 'Nonfiction')).getByText('4.4%')).toBeVisible();
    const unspecifiedCells = rowFor(table, 'Unspecified split').querySelectorAll('td');
    expect(unspecifiedCells[0]).toHaveTextContent('03:50:00');
    expect(unspecifiedCells[1]).toBeEmptyDOMElement();
    expect(unspecifiedCells[2]).toBeEmptyDOMElement();
    expect(unspecifiedCells[3]).toBeEmptyDOMElement();
    expect(rowFor(table, '愚かな薔薇')).toBeVisible();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Sources' }));
    expect(within(legend).getByText('3 sources · 100.0%')).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 2 sources \(66\.7%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Prose — Novel: 1 source \(33\.3%\)/)).toBeInTheDocument();
  });

  it('groups volumes under their Japanese title, reveals which volumes and highlights the combined portion', async () => {
    render(<ReadingBreakdown username="KrokiSan" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for KrokiSan/i,
    });

    expect(screen.getByText('12:25:35 · 100.0%')).toBeInTheDocument();
    expect(screen.getByText(/Manga & comics — Manga: 12:25:35 \(100\.0%\)/)).toBeInTheDocument();

    fireEvent.click(within(table).getByRole('button', { name: /Manga & comics/ }));
    const mangaRow = rowFor(table, 'Manga');
    expect(within(mangaRow).getByText('12:25:35')).toBeVisible();
    expect(within(mangaRow).getByText('1,606 pages')).toBeVisible();
    expect(within(mangaRow).getByText('10 sources')).toBeVisible();
    expect(within(mangaRow).getByText('100.0%')).toBeVisible();

    const koroRow = rowFor(table, /^暗殺教室/);
    expect(within(koroRow).getByText('8 volumes')).toBeVisible();
    expect(within(koroRow).getByText('10:40:45')).toBeVisible();
    expect(within(koroRow).getByText('1,369 pages')).toBeVisible();
    expect(within(koroRow).getByText('85.9%')).toBeVisible();
    expect(within(koroRow).queryByText(/sources/)).toBeNull();

    const volumeButton = within(koroRow).getByRole('button', { name: /8 volumes/ });
    expect(volumeButton).toHaveAttribute('aria-expanded', 'false');
    const popoverId = volumeButton.getAttribute('aria-controls');
    expect(popoverId).toBeTruthy();
    const popover = document.getElementById(popoverId!) as HTMLElement;
    expect(popover).toBeInTheDocument();
    expect(popover).not.toBeVisible();

    const volumeWrap = volumeButton.closest('.reading-breakdown-volumes') as HTMLElement;
    fireEvent.mouseEnter(volumeWrap);
    expect(volumeButton).toHaveAttribute('aria-expanded', 'true');
    expect(popover).toBeVisible();
    fireEvent.mouseLeave(volumeWrap);
    expect(volumeButton).toHaveAttribute('aria-expanded', 'false');
    expect(popover).not.toBeVisible();

    fireEvent.click(volumeButton);
    expect(volumeButton).toHaveAttribute('aria-expanded', 'true');
    expect(popover).toBeVisible();
    expect(within(popover).getByText('9')).toBeVisible();
    expect(within(popover).getByText('10')).toBeVisible();
    expect(within(popover).getByText('16')).toBeVisible();
    expect(lastHighlight()).toBeNull();

    const titleButton = within(koroRow).getByRole('button', { name: '暗殺教室' });
    expect(titleButton).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(titleButton);
    expect(titleButton).toHaveAttribute('aria-pressed', 'true');
    expect(titleButton.closest('tr')).toHaveClass('is-selected');
    expect(lastHighlight()).toMatchObject({
      parentSliceId: 'manga_and_comics-manga',
      label: '暗殺教室',
      value: 38445,
      valueText: '10:40:45',
      percentText: '85.9%',
      startFraction: 0,
    });
    expect(lastHighlight()?.spanFraction).toBeCloseTo(38445 / 44735);
    expect(screen.getByRole('status')).toHaveTextContent('暗殺教室 — 10:40:45 (85.9% of total)');

    const yonaRow = rowFor(table, /^暁のヨナ/);
    expect(within(yonaRow).getByText('Vol. 48')).toBeVisible();
    expect(within(yonaRow).getByText('01:44:45')).toBeVisible();
    expect(within(yonaRow).getByText('224 pages')).toBeVisible();
    expect(within(yonaRow).getByText('14.0%')).toBeVisible();

    const yonaButton = within(yonaRow).getByRole('button', { name: '暁のヨナ' });
    fireEvent.click(yonaButton);
    expect(yonaButton).toHaveAttribute('aria-pressed', 'true');
    expect(titleButton).toHaveAttribute('aria-pressed', 'false');
    expect(lastHighlight()).toMatchObject({
      parentSliceId: 'manga_and_comics-manga',
      label: '暁のヨナ',
      value: 6285,
      valueText: '01:44:45',
      percentText: '14.0%',
    });
    expect(lastHighlight()?.startFraction).toBeCloseTo(38445 / 44735);
    expect(lastHighlight()?.spanFraction).toBeCloseTo(6285 / 44735);
    expect(screen.getByRole('status')).toHaveTextContent('暁のヨナ — 01:44:45 (14.0% of total)');

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    const spyButton = within(rowFor(table, /^SPY×FAMILY/)).getByRole('button', {
      name: 'SPY×FAMILY',
    });
    fireEvent.click(spyButton);
    expect(spyButton).toHaveAttribute('aria-pressed', 'true');
    expect(lastHighlight()).toMatchObject({
      parentSliceId: 'manga_and_comics-manga',
      label: 'SPY×FAMILY',
      value: 13,
      valueText: '13 pages',
      percentText: '0.8%',
    });
    expect(lastHighlight()?.startFraction).toBeCloseTo((1369 + 224) / 1606);
    expect(lastHighlight()?.spanFraction).toBeCloseTo(13 / 1606);
    expect(screen.getByRole('status')).toHaveTextContent('SPY×FAMILY — 13 pages (0.8% of total)');

    const spyRow = rowFor(table, /^SPY×FAMILY/);
    expect(within(spyRow).getByText('Vol. 1')).toBeVisible();
    expect(spyRow.querySelectorAll('td')[0]).toBeEmptyDOMElement();
    expect(spyRow.querySelectorAll('td')[2]).toBeEmptyDOMElement();
    expect(spyRow.querySelectorAll('td')[3]).toBeEmptyDOMElement();
    expect(within(spyRow).getByText('13 pages')).toBeVisible();
    expect(within(spyRow).queryByText(/sources/)).toBeNull();
  });

  it('shows Lisaveeta time discrepancy as a tooltip on the total cell while keeping accounted table totals', async () => {
    const { container } = render(<ReadingBreakdown username="Lisaveeta" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for Lisaveeta/i,
    });

    expect(screen.queryByText(/No category breakdown/)).toBeNull();
    expect(within(metricGroup).getByRole('button', { name: 'Pages' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Not accounted for')).toBeNull();
    expect(within(legend).getByText('4 pages · 8.5%')).toBeInTheDocument();
    expect(within(legend).getByText('43 pages · 91.5%')).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Lisaveeta.*reading breakdown by subcategory \(Pages\)/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/Prose — Nonfiction: 4 pages \(8\.5%\)/)).toBeInTheDocument();
    expect(screen.getByText(/Others — Textbook: 43 pages \(91\.5%\)/)).toBeInTheDocument();

    const totalRow = rowFor(table, 'Total');
    const timeMismatch = totalRow.querySelector('.reading-breakdown-total-mismatch') as HTMLElement;
    expect(timeMismatch).toHaveTextContent('');
    expect(timeMismatch).toHaveAttribute(
      'title',
      'Not accounted for: 01:00:00 · Reported total: 01:00:00',
    );
    expect(within(totalRow).getByText('47 pages')).toBeVisible();
    expect(within(totalRow).getByText('2 sources')).toBeVisible();
    expect(within(totalRow).getByText('100.0%')).toBeVisible();
    expect(totalRow.querySelectorAll('td')[2]).toBeEmptyDOMElement();
    expect(within(table).queryByRole('rowheader', { name: 'Not accounted for' })).toBeNull();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Time' }));
    expect(
      screen.getByText('Time data is unavailable for Lisaveeta in Winter 2026.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(within(table).getByRole('columnheader', { name: 'Time share' })).toBeInTheDocument();
    expect(
      (
        rowFor(table, 'Total').querySelector('.reading-breakdown-total-mismatch') as HTMLElement
      ).getAttribute('title'),
    ).toBe('Not accounted for: 01:00:00 · Reported total: 01:00:00');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows positive and overshoot discrepancies as wavy total-cell tooltips without changing shares', async () => {
    const goly = render(<ReadingBreakdown username="GolyBidoof" />);
    const golyLegend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const golyTable = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for GolyBidoof/i,
    });

    expect(golyLegend).toHaveTextContent('02:49:00 · 35.4%');
    expect(golyLegend).toHaveTextContent('05:08:00 · 64.6%');
    const golyTotalRow = rowFor(golyTable, 'Total');
    const golyTime = within(golyTotalRow).getByText('07:57:00');
    expect(golyTime).toHaveClass('reading-breakdown-total-mismatch');
    expect(golyTime).not.toHaveClass('reading-breakdown-total-mismatch--plain');
    expect(golyTime).toHaveAttribute(
      'title',
      'Not accounted for: 00:05:00 · Reported total: 08:02:00',
    );
    expect(golyTotalRow).toHaveTextContent(
      'Not accounted for: 00:05:00 · Reported total: 08:02:00',
    );
    expect(golyTotalRow.querySelectorAll('.reading-breakdown-total-mismatch')).toHaveLength(1);
    expect(within(golyTotalRow).getByText('100.0%')).toBeVisible();
    expect(await axe(goly.container)).toHaveNoViolations();
    cleanup();

    const eefara = render(<ReadingBreakdown username="eefara" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for eefara/i,
    });

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(legend).toHaveTextContent('169 pages · 83.3%');
    expect(legend).toHaveTextContent('34 pages · 16.7%');
    expect(screen.queryByText('Not accounted for')).toBeNull();
    const totalRow = rowFor(table, 'Total');
    const pagesMismatch = within(totalRow).getByText('203 pages');
    expect(pagesMismatch).toHaveClass('reading-breakdown-total-mismatch');
    expect(pagesMismatch).toHaveAttribute(
      'title',
      'Not accounted for: -34 pages · Reported total: 169 pages',
    );
    expect(within(totalRow).getByText('100.0%')).toBeVisible();
    expect(within(table).queryByRole('rowheader', { name: 'Not accounted for' })).toBeNull();
    expect(await axe(eefara.container)).toHaveNoViolations();
  });

  it('highlights the selected source portion on the pie chart', async () => {
    const { container } = render(<ReadingBreakdown username="Belerith" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for Belerith/i,
    });

    fireEvent.click(within(table).getByRole('button', { name: /Prose/ }));
    expect(lastHighlight()).toBeNull();

    const lightNovelButton = within(table).getByRole('button', {
      name: '狼と香辛料',
    });
    expect(lightNovelButton).toHaveAttribute('aria-pressed', 'false');
    expect(
      within(lightNovelButton.closest('tr') as HTMLElement).getByText('Vol. 24'),
    ).toBeVisible();
    fireEvent.click(lightNovelButton);
    expect(lightNovelButton).toHaveAttribute('aria-pressed', 'true');
    expect(lightNovelButton.closest('tr')).toHaveClass('is-selected');
    expect(lastHighlight()).toEqual({
      parentSliceId: 'prose-light_novel',
      label: '狼と香辛料',
      value: 7260,
      valueText: '02:01:00',
      percentText: '49.6%',
      startFraction: 0,
      spanFraction: 1,
    });
    expect(screen.getByRole('status')).toHaveTextContent('狼と香辛料 — 02:01:00 (49.6% of total)');

    const novelButton = within(table).getByRole('button', { name: '団十郎切腹事件' });
    fireEvent.click(novelButton);
    expect(lightNovelButton).toHaveAttribute('aria-pressed', 'false');
    expect(novelButton).toHaveAttribute('aria-pressed', 'true');
    expect(lastHighlight()).toEqual({
      parentSliceId: 'prose-novel',
      label: '団十郎切腹事件',
      value: 5760,
      valueText: '01:36:00',
      percentText: '39.3%',
      startFraction: 0,
      spanFraction: 1,
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      '団十郎切腹事件 — 01:36:00 (39.3% of total)',
    );

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(lastHighlight()).toEqual({
      parentSliceId: 'prose-novel',
      label: '団十郎切腹事件',
      value: 42,
      valueText: '42 pages',
      percentText: '29.4%',
      startFraction: 0,
      spanFraction: 1,
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      '団十郎切腹事件 — 42 pages (29.4% of total)',
    );
    expect(novelButton).toHaveAttribute('aria-pressed', 'true');
    expect(await axe(container)).toHaveNoViolations();

    fireEvent.click(screen.getByRole('button', { name: 'Clear highlighted title' }));
    expect(lastHighlight()).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
    expect(novelButton).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Characters' }));
    fireEvent.click(novelButton);
    expect(novelButton).toHaveAttribute('aria-pressed', 'true');
    expect(lastHighlight()).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Characters data is unavailable for 団十郎切腹事件.',
    );
  });

  it('keeps the same pie slices while revealing volumes or opening category and reader drilldowns', () => {
    render(<ReadingBreakdown mode="marathon" />);
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    const initialSlices = lastSlices();

    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    expect(lastSlices()).toBe(initialSlices);

    const koroRow = rowFor(table, /^暗殺教室/);
    const volumeWrap = within(koroRow)
      .getByRole('button', { name: /8 volumes/ })
      .closest('.reading-breakdown-volumes') as HTMLElement;
    fireEvent.mouseEnter(volumeWrap);
    fireEvent.mouseLeave(volumeWrap);
    fireEvent.click(within(koroRow).getByRole('button', { name: /8 volumes/ }));
    expect(lastSlices()).toBe(initialSlices);

    fireEvent.click(within(koroRow).getByRole('button', { name: '1 reader' }));
    expect(lastSlices()).toBe(initialSlices);
  });

  it('drills down a profile pie and table from category buttons and slices', () => {
    render(<ReadingBreakdown username="GolyBidoof" />);
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for GolyBidoof/i,
    });
    const proseButton = within(legend).getByRole('button', { name: /Prose/ });
    const mangaButton = within(legend).getByRole('button', { name: /Manga & comics/ });
    const proseToggle = within(table).getByRole('button', { name: /Prose/ });
    const mangaToggle = within(table).getByRole('button', { name: /Manga & comics/ });

    expect(proseButton).toHaveAttribute('aria-pressed', 'false');
    expect(mangaButton).toHaveAttribute('aria-pressed', 'false');
    expect(proseToggle).toHaveAttribute('aria-expanded', 'false');
    expect(mangaToggle).toHaveAttribute('aria-expanded', 'false');
    expect(lastSlices().map((slice) => slice.label)).toEqual(['Novel', 'Manga']);

    fireEvent.click(proseButton);
    expect(proseButton).toHaveAttribute('aria-pressed', 'true');
    expect(proseButton.closest('li')).toHaveClass('is-focused');
    expect(proseToggle).toHaveAttribute('aria-expanded', 'true');
    expect(rowFor(table, 'Novel')).toBeVisible();
    expect(lastSlices().map((slice) => slice.label)).toEqual(['Novel']);
    expect(
      screen.getByText(
        'Showing Prose subcategories in the pie chart. Select Prose again to show all subcategories.',
      ),
    ).toBeInTheDocument();

    fireEvent.click(proseButton);
    expect(proseButton).toHaveAttribute('aria-pressed', 'false');
    expect(lastSlices().map((slice) => slice.label)).toEqual(['Novel', 'Manga']);

    const onSliceClick = chartHook.calls[chartHook.calls.length - 1]?.onSliceClick;
    expect(onSliceClick).toBeTypeOf('function');
    act(() => onSliceClick?.('manga_and_comics-manga'));
    expect(mangaButton).toHaveAttribute('aria-pressed', 'true');
    expect(mangaToggle).toHaveAttribute('aria-expanded', 'true');
    expect(lastSlices().map((slice) => slice.label)).toEqual(['Manga']);
  });

  it('keeps the same pie slices when highlighting a title in a user breakdown', () => {
    render(<ReadingBreakdown username="Belerith" />);
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for Belerith/i,
    });
    const initialSlices = lastSlices();

    fireEvent.click(within(table).getByRole('button', { name: /Prose/ }));
    expect(lastSlices()).toBe(initialSlices);
    fireEvent.click(within(table).getByRole('button', { name: '狼と香辛料' }));
    expect(lastSlices()).toBe(initialSlices);
    expect(lastHighlight()).not.toBeNull();
  });

  it('shows single-volume, part and series-number labels on grouped titles', () => {
    render(<ReadingBreakdown username="GolyBidoof" />);
    const table = screen.getByRole('table', {
      name: /reading breakdown by category and subcategory for GolyBidoof/i,
    });

    fireEvent.click(within(table).getByRole('button', { name: /Manga & comics/ }));
    const brideRow = rowFor(table, /^魔法使いの嫁/);
    expect(within(brideRow).getByText('Vol. 12')).toBeVisible();
    expect(within(brideRow).getByText('00:37:00')).toBeVisible();
    expect(within(brideRow).getByText('86 pages')).toBeVisible();
    expect(within(brideRow).queryByText(/source/)).toBeNull();

    fireEvent.click(within(table).getByRole('button', { name: /Prose/ }));
    const naruseRow = rowFor(table, /^成瀬は都を駆け抜ける/);
    expect(within(naruseRow).getByText('#3')).toBeVisible();
    expect(within(naruseRow).getByText('02:40:00')).toBeVisible();
    expect(within(naruseRow).getByText('99 pages')).toBeVisible();

    const mahoyoRow = rowFor(table, /^魔法使いの夜/);
    expect(within(mahoyoRow).getByText('下')).toBeVisible();
    expect(within(mahoyoRow).getByText('00:56:00')).toBeVisible();
    expect(within(mahoyoRow).getByText('26 pages')).toBeVisible();

    const anthologyRow = rowFor(table, /^貴女。 百合小説アンソロジー/);
    expect(anthologyRow.querySelector('.reading-breakdown-volume-chip')).toBeNull();
  });

  it('updates labels and table headers when the app language changes while keeping Japanese titles', async () => {
    render(<ReadingBreakdown username="Belerith" />);
    await i18n.changeLanguage('ja');

    expect(screen.getByRole('heading', { name: '読書ジャンル内訳' })).toBeInTheDocument();
    const metricGroup = screen.getByRole('group', { name: '内訳の指標' });
    expect(within(metricGroup).getByRole('button', { name: '時間' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText(/散文 — ライトノベル：02:01:00（49\.6%）/)).toBeInTheDocument();
    const table = screen.getByRole('table', {
      name: /Belerithさんの2026年冬至のジャンル別・サブジャンル別読書内訳/,
    });
    expect(within(table).getByRole('columnheader', { name: '時間の割合' })).toBeInTheDocument();

    fireEvent.click(within(table).getByRole('button', { name: /散文/ }));
    expect(rowFor(table, 'ライトノベル')).toBeVisible();
    const titleRow = rowFor(table, /^狼と香辛料/);
    expect(within(titleRow).getByText('24巻')).toBeVisible();
    expect(within(titleRow).getByText('02:01:00')).toBeVisible();
    expect(within(titleRow).getByText('89ページ')).toBeVisible();
    expect(within(titleRow).queryByText('1作品')).toBeNull();
  });

  it('aggregates an individual user across selected included marathons', () => {
    render(
      <ReadingBreakdown username="GolyBidoof" userMarathonNames={['Summer 2025', 'Winter 2026']} />,
    );
    expect(screen.getByText('Selected marathons')).toBeInTheDocument();
    const table = screen.getByRole('table', {
      name: /Selected-marathon reading breakdown by category and subcategory for GolyBidoof/i,
    });
    const totalRow = rowFor(table, 'Total');
    expect(within(totalRow).getByText('18:09:00')).toBeVisible();
    expect(within(totalRow).getByText('1,620 pages')).toBeVisible();
    expect(within(totalRow).getByText('9 sources')).toBeVisible();
  });

  it('uses the single selected marathon label for an individual user', () => {
    render(<ReadingBreakdown username="GolyBidoof" userMarathonNames={['Summer 2025']} />);
    expect(
      screen.getByRole('table', {
        name: /Summer 2025 reading breakdown by category and subcategory for GolyBidoof/i,
      }),
    ).toBeInTheDocument();
    const totalRow = rowFor(screen.getByRole('table'), 'Total');
    expect(within(totalRow).getByText('10:12:00')).toBeVisible();
    expect(within(totalRow).getByText('997 pages')).toBeVisible();
  });

  it('leaves zero or negative pages and characters cells empty', () => {
    const autumn = render(<ReadingBreakdown mode="marathon" marathonName="Autumn 2025" />);
    let table = screen.getByRole('table', {
      name: /Autumn 2025 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    const negativeRow = [...table.querySelectorAll('tr.reading-breakdown-title-row')].find((row) =>
      row.textContent?.includes('ちいさな森のオオカミちゃん'),
    ) as HTMLElement;
    let cells = [...negativeRow.querySelectorAll('td')].map((cell) => cell.textContent);
    expect(cells[1]).toBe('22 pages');
    expect(cells[2]).toBe('');
    autumn.unmount();

    const winter = render(<ReadingBreakdown mode="marathon" />);
    table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Video games/ }));
    const zeroPagesRow = [...table.querySelectorAll('tr.reading-breakdown-title-row')].find((row) =>
      row.textContent?.includes('Fuyu no Polaris'),
    ) as HTMLElement;
    cells = [...zeroPagesRow.querySelectorAll('td')].map((cell) => cell.textContent);
    expect(cells[1]).toBe('');
    expect(cells[2]).toBe('102,000 characters');
    winter.unmount();
  });

  it('focuses the marathon pie on a clicked main category and restores all categories', () => {
    render(<ReadingBreakdown mode="marathon" />);
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const proseCard = within(legend).getByRole('button', { name: /Prose/ });

    expect(
      screen.getByText('Select a category to show its subcategories in the pie chart.'),
    ).toBeInTheDocument();
    expect(proseCard).toHaveAttribute('aria-pressed', 'false');
    expect(lastSlices().map((slice) => slice.label)).toEqual([
      'Manga & comics',
      'Prose',
      'Video games & visual novels',
      'Others',
    ]);

    const focusTable = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    expect(within(focusTable).getByRole('button', { name: /Prose/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(proseCard);
    expect(proseCard).toHaveAttribute('aria-pressed', 'true');
    expect(proseCard.closest('li')).toHaveClass('is-focused');
    expect(within(focusTable).getByRole('button', { name: /Prose/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(rowFor(focusTable, 'Novel')).toBeVisible();
    expect(lastSlices().map((slice) => slice.label)).toEqual([
      'Novel',
      'Light novel',
      'Nonfiction',
      'Children’s',
      'Short story',
    ]);
    expect(lastSlices()[0]).toMatchObject({
      value: 210573,
      percentText: '45.9%',
      color: '#A78BFA',
    });
    expect(lastSlices()[0].id).toBe('prose-novel');
    expect(
      screen.getByText(
        'Showing Prose subcategories in the pie chart. Select Prose again to show all categories.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(/Novel: 58:29:33 \(45\.9%\)/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: /Winter 2026 marathon reading breakdown \(Time\)/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(proseCard);
    expect(proseCard).toHaveAttribute('aria-pressed', 'false');
    expect(lastSlices()).toHaveLength(4);
    expect(
      screen.getByText('Select a category to show its subcategories in the pie chart.'),
    ).toBeInTheDocument();
  });

  it('sorts table title rows by the selected metric', () => {
    render(<ReadingBreakdown mode="marathon" />);
    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    const firstTitle = () =>
      table.querySelector('.reading-breakdown-title-row .reading-breakdown-title-toggle')
        ?.textContent;

    expect(firstTitle()).toBe('ひらやすみ');
    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(firstTitle()).toBe('暗殺教室');
    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Characters' }));
    expect(firstTitle()).toBe('魔道祖師');
    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Sources' }));
    expect(firstTitle()).toBe('暗殺教室');
    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Time' }));
    expect(firstTitle()).toBe('ひらやすみ');
  });

  it('renders the whole-marathon breakdown with aggregated sources and hides unknown material', async () => {
    const { container } = render(<ReadingBreakdown mode="marathon" />);

    expect(screen.getByRole('heading', { name: 'Marathon reading breakdown' })).toBeInTheDocument();
    expect(
      screen.getByText('How the Winter 2026 marathon spent its reading across types and metrics.'),
    ).toBeInTheDocument();

    const metricGroup = screen.getByRole('group', { name: 'Breakdown metric' });
    expect(within(metricGroup).getByRole('button', { name: 'Time' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    expect(within(legend).getByText('Manga & comics')).toBeInTheDocument();
    expect(legend).toHaveTextContent('146:09:04 · 51.0%');
    expect(legend).toHaveTextContent('127:18:39 · 44.4%');
    expect(legend).toHaveTextContent('13:08:00 · 4.6%');
    expect(legend).toHaveTextContent('00:15:00 · 0.1%');

    expect(
      screen.getByRole('img', {
        name: /Winter 2026 marathon reading breakdown \(Time\)/i,
      }),
    ).toBeInTheDocument();
    expect(chartHook.calls[chartHook.calls.length - 1]?.showCallouts).toBe(true);
    expect(lastSlices().map((slice) => slice.label)).toEqual([
      'Manga & comics',
      'Prose',
      'Video games & visual novels',
      'Others',
    ]);
    expect(screen.getByText(/Manga & comics: 146:09:04 \(51\.0%\)/)).toBeInTheDocument();
    expect(
      screen.queryByRole('list', { name: 'Reading subcategories shown in the pie chart' }),
    ).toBeNull();

    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    expect(
      within(table).getByRole('columnheader', { name: 'Sources / readers' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        'Select a category with subcategories to show or hide its detailed rows and sources.',
      ),
    ).toBeInTheDocument();

    const totalRow = rowFor(table, 'Total');
    const timeMismatch = within(totalRow).getByText('286:50:43');
    expect(timeMismatch).toHaveClass('reading-breakdown-total-mismatch');
    expect(timeMismatch).toHaveClass('reading-breakdown-total-mismatch--plain');
    expect(timeMismatch).toHaveAttribute(
      'title',
      'Not accounted for: 24:06:00 · Reported total: 310:56:43',
    );

    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    expect(rowFor(table, 'Manga')).toBeVisible();
    const hirayasumiRow = rowFor(table, /^ひらやすみ/);
    expect(within(hirayasumiRow).getByText('11:06:00')).toBeVisible();
    expect(within(hirayasumiRow).getByText('822 pages')).toBeVisible();
    expect(within(hirayasumiRow).getByText('6,004 characters')).toBeVisible();
    expect(within(hirayasumiRow).getByText('4 volumes')).toBeVisible();
    expect(within(hirayasumiRow).queryByText(/source/)).toBeNull();

    const volumesButton = within(hirayasumiRow).getByRole('button', { name: /4 volumes/ });
    fireEvent.click(volumesButton);
    const volumePopoverId = volumesButton.getAttribute('aria-controls');
    const volumePopover = document.getElementById(volumePopoverId!) as HTMLElement;
    expect(volumePopover).toBeVisible();
    expect(
      [...volumePopover.querySelectorAll('.reading-breakdown-volume-pill')].map(
        (pill) => pill.textContent,
      ),
    ).toEqual(['1', '2', '4', '7']);
    const activePills = () =>
      [...volumePopover.querySelectorAll('.reading-breakdown-volume-pill.is-active')].map(
        (pill) => pill.textContent,
      );
    expect(activePills()).toEqual([]);
    fireEvent.click(volumesButton);
    expect(volumePopover).not.toBeVisible();

    const readersButton = within(hirayasumiRow).getByRole('button', { name: '4 readers' });
    expect(readersButton.closest('td')).toBe(hirayasumiRow.querySelectorAll('td')[3]);
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(readersButton);
    expect(readersButton).toHaveAttribute('aria-expanded', 'true');
    const hirayasumiReaderRows = Array.from(
      table.querySelectorAll('.reading-breakdown-reader-detail-row'),
    ) as HTMLElement[];
    expect(hirayasumiReaderRows).toHaveLength(2);
    expect(hirayasumiReaderRows[0]).toHaveTextContent('Aitoru');
    expect(within(hirayasumiReaderRows[0]).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringContaining('user=Aitoru'),
    );
    expect(hirayasumiReaderRows[1]).toHaveTextContent('…and 3 more!');
    expect(
      [...hirayasumiReaderRows[1].querySelectorAll('td')].map((cell) => cell.textContent),
    ).toEqual(['07:19:00', '662 pages', '6,004 characters', '4 sources', '']);
    expect(volumePopover).toBeVisible();
    fireEvent.click(readersButton);
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(volumePopover).not.toBeVisible();

    const conanRow = rowFor(table, /^名探偵コナン/);
    expect(conanRow).toHaveTextContent('08:32:43');
    const conanReadersButton = within(conanRow).getByRole('button', { name: '5 readers' });
    fireEvent.click(conanReadersButton);
    expect(conanReadersButton).toHaveAttribute('aria-expanded', 'true');
    const conanReaderRows = Array.from(
      table.querySelectorAll('.reading-breakdown-reader-detail-row'),
    ) as HTMLElement[];
    expect(conanReaderRows).toHaveLength(2);
    expect(conanReaderRows[0]).toHaveTextContent('Roags');
    expect(conanReaderRows[0]).not.toHaveClass('reading-breakdown-reader-detail-row--aggregate');
    expect(conanReaderRows[1]).toHaveClass('reading-breakdown-reader-detail-row--aggregate');
    expect(conanReaderRows[1]).toHaveTextContent('…and 4 more!');
    expect([...conanReaderRows[1].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '06:40:43',
      '296 pages',
      '',
      '4 sources',
      '',
    ]);
    fireEvent.click(conanReadersButton);
    expect(conanReadersButton).toHaveAttribute('aria-expanded', 'false');

    const koroRow = rowFor(table, /^暗殺教室/);
    expect(koroRow).toHaveTextContent('10:40:45');
    const koroReadersButton = within(koroRow).getByRole('button', { name: '1 reader' });
    fireEvent.click(koroReadersButton);
    expect(koroReadersButton).toHaveAttribute('aria-expanded', 'true');
    const koroReaderRows = Array.from(
      table.querySelectorAll('.reading-breakdown-reader-detail-row'),
    ) as HTMLElement[];
    expect(koroReaderRows).toHaveLength(1);
    expect(koroReaderRows[0]).toHaveTextContent('KrokiSan');
    expect(within(koroReaderRows[0]).getByRole('link')).toHaveAttribute(
      'href',
      expect.stringContaining('user=KrokiSan'),
    );
    expect([...koroReaderRows[0].querySelectorAll('td')].map((cell) => cell.textContent)).toEqual([
      '10:40:45',
      '1,369 pages',
      '',
      '8 sources',
      '',
    ]);
    expect(screen.queryByText('…and 1 more!')).toBeNull();
    fireEvent.click(koroReadersButton);
    expect(koroReadersButton).toHaveAttribute('aria-expanded', 'false');

    expect(screen.queryByText('trunklayer')).toBeNull();
    expect(screen.queryByText('coraldragonstar')).toBeNull();
    expect(screen.queryByText(/UNKNOWN/i)).toBeNull();
    expect(screen.queryByText(/likely/i)).toBeNull();
    expect(screen.queryByText(/Kimono/i)).toBeNull();

    fireEvent.click(within(table).getByRole('button', { name: /^Others/ }));
    expect(rowFor(table, /^Textbook/)).toBeVisible();
    expect(within(table).queryByRole('rowheader', { name: /Unknown source/ })).toBeNull();
    expect(within(table).queryByRole('rowheader', { name: /Graded reader/ })).toBeNull();

    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Pages' }));
    expect(lastSlices().map((slice) => slice.label)).toEqual(['Manga & comics', 'Prose', 'Others']);
    const pagesMismatch = within(totalRow).getByText('13,993.5 pages');
    expect(pagesMismatch).toHaveClass('reading-breakdown-total-mismatch');
    expect(pagesMismatch).toHaveAttribute(
      'title',
      'Not accounted for: 14.5 pages · Reported total: 14,008 pages',
    );
    fireEvent.click(within(metricGroup).getByRole('button', { name: 'Characters' }));
    expect(lastSlices().map((slice) => slice.label)).toEqual([
      'Prose',
      'Video games & visual novels',
      'Manga & comics',
      'Others',
    ]);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('renders an integrated single-marathon breakdown for the selected season', () => {
    render(<ReadingBreakdown mode="marathon" marathonName="Summer 2024" />);

    expect(screen.getByRole('heading', { name: 'Marathon reading breakdown' })).toBeInTheDocument();
    expect(
      screen.getByText('How the Summer 2024 marathon spent its reading across types and metrics.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Summer 2024 marathon reading breakdown \(Time\)/i }),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', {
      name: /Summer 2024 marathon reading breakdown by category and subcategory/i,
    });
    const totalRow = rowFor(table, 'Total');
    expect(within(totalRow).getByText('45:43:00')).toBeVisible();
    expect(within(totalRow).getByText('45:43:00')).toHaveAttribute(
      'title',
      'Not accounted for: 06:07:00 · Reported total: 51:50:00',
    );
    expect(screen.queryByText('Not accounted for')).toBeNull();
  });

  it('aggregates all selected marathons in all-time mode', () => {
    render(
      <ReadingBreakdown
        mode="allTime"
        allTimeMarathonNames={['Summer 2024', 'Summer 2025', 'Winter 2026', 'Autumn 2025']}
      />,
    );

    expect(screen.getByRole('heading', { name: 'All-time reading breakdown' })).toBeInTheDocument();
    expect(
      screen.getByText('How the selected marathons spent their reading across types and metrics.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Broken down from source data/)).toBeNull();
    expect(
      screen.getByRole('img', {
        name: /all-time reading breakdown for the selected marathons \(Time\)/i,
      }),
    ).toBeInTheDocument();
    const table = screen.getByRole('table', {
      name: /All-time reading breakdown by category and subcategory/i,
    });
    expect(within(rowFor(table, 'Total')).getByText('748:41:34')).toBeVisible();
    expect(screen.getByRole('list', { name: 'Reading categories and totals' })).toBeInTheDocument();

    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));
    const michiboshiRow = rowFor(table, /^三ツ星カラーズ/);
    expect(within(michiboshiRow).getByText("SUM '24 · WIN '26")).toBeVisible();
    const readersButton = within(michiboshiRow).getByRole('button', { name: '1 reader' });
    fireEvent.click(readersButton);
    expect(michiboshiRow).toHaveClass('is-selected');
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(screen.queryByText('…and 1 more!')).toBeNull();
  });

  it('highlights title rows with only anonymous readers without opening a drilldown', async () => {
    const { container } = render(
      <ReadingBreakdown
        mode="allTime"
        allTimeMarathonNames={[
          'Summer 2024',
          'Fall 2024',
          'Spring 2025',
          'Autumn 2025',
          'Winter 2026',
        ]}
      />,
    );
    const table = screen.getByRole('table', {
      name: /All-time reading breakdown by category and subcategory/i,
    });
    fireEvent.click(within(table).getByRole('button', { name: /^Manga & comics/ }));

    const yotsubaRow = rowFor(table, /^よつばと！/);
    const titleButton = within(yotsubaRow).getByRole('button', { name: 'よつばと！' });
    const readersButton = within(yotsubaRow).getByRole('button', { name: '8 readers' });
    const summer2024Button = within(yotsubaRow).getByRole('button', {
      name: 'Highlight readers who read in Summer 2024',
    });
    expect(summer2024Button).toHaveTextContent("SUM '24");
    expect(titleButton).toHaveAttribute('aria-pressed', 'false');
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    expect(readersButton).toHaveAttribute('aria-pressed', 'false');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);

    const popover = yotsubaRow.querySelector('.reading-breakdown-volume-popover') as HTMLElement;
    const activePills = () =>
      [...popover.querySelectorAll('.reading-breakdown-volume-pill.is-active')].map(
        (pill) => pill.textContent,
      );
    expect(popover).not.toBeVisible();
    expect(activePills()).toEqual([]);

    fireEvent.click(summer2024Button);
    expect(summer2024Button).toHaveAttribute('aria-pressed', 'true');
    expect(popover).toBeVisible();
    expect(activePills()).toEqual(['4', '6']);
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(screen.queryByText('…and 8 more!')).toBeNull();

    fireEvent.click(summer2024Button);
    expect(summer2024Button).toHaveAttribute('aria-pressed', 'false');
    expect(popover).not.toBeVisible();
    expect(activePills()).toEqual([]);

    fireEvent.click(readersButton);
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    expect(readersButton).toHaveAttribute('aria-pressed', 'true');
    expect(yotsubaRow).toHaveClass('is-selected');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(screen.queryByText('…and 8 more!')).toBeNull();

    fireEvent.click(readersButton);
    expect(readersButton).toHaveAttribute('aria-pressed', 'false');
    expect(yotsubaRow).not.toHaveClass('is-selected');

    fireEvent.click(titleButton);
    expect(titleButton).toHaveAttribute('aria-pressed', 'true');
    expect(yotsubaRow).toHaveClass('is-selected');
    expect(readersButton).toHaveAttribute('aria-expanded', 'false');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(screen.queryByText('…and 8 more!')).toBeNull();

    fireEvent.click(titleButton);
    expect(titleButton).toHaveAttribute('aria-pressed', 'false');
    expect(yotsubaRow).not.toHaveClass('is-selected');
    expect(table.querySelectorAll('.reading-breakdown-reader-detail-row')).toHaveLength(0);
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows an explicit unavailable state for marathons without prepared breakdown data', () => {
    const single = render(<ReadingBreakdown mode="marathon" marathonName="Winter 2027" />);
    expect(
      screen.getByText('Reading breakdown data is not available for the Winter 2027 marathon yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
    single.unmount();

    const partial = render(
      <ReadingBreakdown mode="allTime" allTimeMarathonNames={['Summer 2024', 'Winter 2027']} />,
    );
    expect(
      screen.getByText('Broken down from source data for 1 of 2 selected marathons.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    partial.unmount();

    render(
      <ReadingBreakdown mode="allTime" allTimeMarathonNames={['Winter 2027', 'Spring 2027']} />,
    );
    expect(screen.getByRole('heading', { name: 'All-time reading breakdown' })).toBeInTheDocument();
    expect(
      screen.getByText('No reading breakdown data is available for the selected marathons yet.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('focuses a category and opens its table drilldown when a pie slice is clicked', () => {
    render(<ReadingBreakdown mode="marathon" />);
    const table = screen.getByRole('table', {
      name: /Winter 2026 marathon reading breakdown by category and subcategory/i,
    });
    const legend = screen.getByRole('list', { name: 'Reading categories and totals' });
    const proseCard = within(legend).getByRole('button', { name: /Prose/ });
    const proseToggle = within(table).getByRole('button', { name: /Prose/ });
    expect(proseToggle).toHaveAttribute('aria-expanded', 'false');

    const onSliceClick = chartHook.calls[chartHook.calls.length - 1]?.onSliceClick;
    expect(onSliceClick).toBeTypeOf('function');
    act(() => onSliceClick?.('broad-prose'));

    expect(proseCard).toHaveAttribute('aria-pressed', 'true');
    expect(proseToggle).toHaveAttribute('aria-expanded', 'true');
    expect(rowFor(table, 'Novel')).toBeVisible();
    expect(lastSlices().map((slice) => slice.label)).toEqual([
      'Novel',
      'Light novel',
      'Nonfiction',
      'Children’s',
      'Short story',
    ]);

    fireEvent.click(proseCard);
    const mangaCard = within(legend).getByRole('button', { name: /Manga & comics/ });
    act(() => onSliceClick?.('broad-manga_and_comics'));
    expect(mangaCard).toHaveAttribute('aria-pressed', 'true');
    expect(within(table).getByRole('button', { name: /Manga & comics/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(rowFor(table, 'Manga')).toBeVisible();
  });

  it('renders nothing for a reader outside the breakdown data', () => {
    const { container } = render(<ReadingBreakdown username="nobody-here" />);
    expect(container).toBeEmptyDOMElement();
  });
});
