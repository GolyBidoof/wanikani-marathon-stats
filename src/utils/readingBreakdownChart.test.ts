import { describe, expect, it, vi } from 'vitest';
import type { TooltipItem } from 'chart.js/auto';
import {
  buildReadingBreakdownChartConfig,
  getReadingBreakdownHighlightAngles,
} from './readingBreakdownChart';

const slices = [
  {
    id: 'prose-light_novel',
    label: 'Light novel',
    value: 7260,
    valueText: '02:01:00',
    percentText: '49.6%',
    color: '#C4B0FF',
    tooltipTitle: 'Light novel',
    tooltipLines: ['Prose total · Time: 04:04:00 (100.0%)', 'Light novel · Time: 02:01:00 (49.6%)'],
  },
  {
    id: 'prose-novel',
    label: 'Novel',
    value: 5760,
    valueText: '01:36:00',
    percentText: '39.3%',
    color: '#A78BFA',
    tooltipTitle: 'Novel',
    tooltipLines: ['Prose total · Time: 04:04:00 (100.0%)', 'Novel · Time: 01:36:00 (39.3%)'],
  },
];

describe('buildReadingBreakdownChartConfig', () => {
  it('uses one slice per subcategory with its shade color', () => {
    const config = buildReadingBreakdownChartConfig(slices);
    expect(config.type).toBe('pie');
    expect(config.data.labels).toEqual(['Light novel', 'Novel']);
    expect(config.data.datasets[0]?.data).toEqual([7260, 5760]);
    expect(config.data.datasets[0]?.backgroundColor).toEqual(['#C4B0FF', '#A78BFA']);
  });

  it('removes callout padding when callouts are hidden for a marathon chart', () => {
    const config = buildReadingBreakdownChartConfig(slices, false, { current: null }, false);
    expect(config.options?.layout?.padding).toEqual({
      top: 10,
      bottom: 10,
      left: 10,
      right: 10,
    });
  });

  it('invokes the slice click callback with the clicked slice id', () => {
    const onSliceClick = vi.fn();
    const config = buildReadingBreakdownChartConfig(
      slices,
      false,
      { current: null },
      true,
      onSliceClick,
    );
    const onClick = config.options?.onClick as
      ((event: unknown, elements: Array<{ index: number }>) => void) | undefined;
    onClick?.({}, [{ index: 1 }]);
    expect(onSliceClick).toHaveBeenCalledWith('prose-novel');
    onClick?.({}, []);
    expect(onSliceClick).toHaveBeenCalledTimes(1);
  });

  it('shows the main-category total and hovered subcategory total in the tooltip', () => {
    const config = buildReadingBreakdownChartConfig(slices);
    const tooltip = config.options?.plugins?.tooltip;
    const item = { dataIndex: 0 } as TooltipItem<'pie'>;
    const title = tooltip?.callbacks?.title as
      ((items: TooltipItem<'pie'>[]) => string | string[] | undefined) | undefined;
    const label = tooltip?.callbacks?.label as
      ((item: TooltipItem<'pie'>) => string | string[] | undefined) | undefined;
    expect(title?.([item])).toBe('Light novel');
    expect(label?.(item)).toEqual([
      'Prose total · Time: 04:04:00 (100.0%)',
      'Light novel · Time: 02:01:00 (49.6%)',
    ]);
  });
});

describe('getReadingBreakdownHighlightAngles', () => {
  it('positions title highlights at different offsets within the same pie slice', () => {
    const arc = { startAngle: -Math.PI / 2, endAngle: (Math.PI * 3) / 2 };
    const first = getReadingBreakdownHighlightAngles(arc, {
      startFraction: 0,
      spanFraction: 38445 / 44735,
    });
    const second = getReadingBreakdownHighlightAngles(arc, {
      startFraction: 38445 / 44735,
      spanFraction: 6285 / 44735,
    });

    expect(first.startAngle).toBeCloseTo(-Math.PI / 2);
    expect(second.startAngle).toBeGreaterThan(first.startAngle);
    expect(second.startAngle).toBeCloseTo(first.endAngle);
    expect(second.endAngle - second.startAngle).toBeCloseTo((6285 / 44735) * Math.PI * 2);
  });

  it('scales offsets against the parent slice span and clamps to 0–1', () => {
    const arc = { startAngle: 1, endAngle: 1 + Math.PI / 2 };
    const angles = getReadingBreakdownHighlightAngles(arc, {
      startFraction: 0.25,
      spanFraction: 0.5,
    });
    expect(angles.startAngle).toBeCloseTo(1 + Math.PI / 8);
    expect(angles.endAngle).toBeCloseTo(1 + (3 * Math.PI) / 8);

    const clamped = getReadingBreakdownHighlightAngles(arc, {
      startFraction: -2,
      spanFraction: 5,
    });
    expect(clamped.startAngle).toBeCloseTo(1);
    expect(clamped.endAngle).toBeCloseTo(1 + Math.PI / 2);
  });
});
