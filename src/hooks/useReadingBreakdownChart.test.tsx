import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  ReadingBreakdownChartHighlight,
  ReadingBreakdownChartSlice,
} from '../utils/readingBreakdownChart';
import { useReadingBreakdownChart } from './useReadingBreakdownChart';

const chartMock = vi.hoisted(() => {
  class MockChart {
    static instances: MockChart[] = [];
    canvas: HTMLCanvasElement;
    data: {
      labels?: unknown[];
      datasets: Array<{ data?: unknown[]; backgroundColor?: unknown[] }>;
    };
    update = vi.fn();
    resize = vi.fn();
    draw = vi.fn();
    destroy = vi.fn();

    constructor(context: { canvas: HTMLCanvasElement }, config: { data: MockChart['data'] }) {
      this.canvas = context.canvas;
      this.data = config.data;
      MockChart.instances.push(this);
    }
  }

  return { MockChart };
});

vi.mock('chart.js/auto', () => ({ Chart: chartMock.MockChart }));

const makeSlices = (value: number): ReadingBreakdownChartSlice[] => [
  {
    id: 'prose-novel',
    label: 'Novel',
    value,
    valueText: '01:00:00',
    percentText: '100.0%',
    color: '#A78BFA',
    tooltipTitle: 'Novel',
    tooltipLines: ['Prose total'],
  },
];

const highlight: ReadingBreakdownChartHighlight = {
  parentSliceId: 'prose-novel',
  label: 'Novel',
  value: 100,
  valueText: '01:00:00',
  percentText: '100.0%',
  startFraction: 0,
  spanFraction: 1,
};

function Harness({
  slices,
  highlight: activeHighlight = null,
  showCallouts = true,
}: {
  slices: ReadingBreakdownChartSlice[];
  highlight?: ReadingBreakdownChartHighlight | null;
  showCallouts?: boolean;
}) {
  const { containerRef, canvasRef } = useReadingBreakdownChart({
    slices,
    scope: 'test',
    enabled: true,
    highlight: activeHighlight,
    showCallouts,
  });
  return (
    <div ref={containerRef}>
      <canvas ref={canvasRef} />
    </div>
  );
}

describe('useReadingBreakdownChart', () => {
  beforeEach(() => {
    chartMock.MockChart.instances = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return { canvas: this } as unknown as CanvasRenderingContext2D;
    });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => 320,
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get: () => 320,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reuses the chart instance and updates data in place without replaying animation', () => {
    const firstSlices = makeSlices(100);
    const secondSlices = makeSlices(200);
    const { rerender, unmount } = render(<Harness slices={firstSlices} />);

    expect(chartMock.MockChart.instances).toHaveLength(1);
    const chart = chartMock.MockChart.instances[0];
    expect(chart.update).toHaveBeenCalledTimes(1);

    rerender(<Harness slices={secondSlices} />);
    expect(chartMock.MockChart.instances).toHaveLength(1);
    expect(chart).toBe(chartMock.MockChart.instances[0]);
    expect(chart.data.datasets[0]?.data).toEqual([200]);
    expect(chart.update).toHaveBeenCalledTimes(2);
    expect(chart.update).toHaveBeenLastCalledWith('none');

    rerender(<Harness slices={secondSlices} highlight={highlight} />);
    expect(chartMock.MockChart.instances).toHaveLength(1);
    expect(chart.update).toHaveBeenCalledTimes(2);
    expect(chart.draw).toHaveBeenCalledTimes(1);

    rerender(<Harness slices={secondSlices} highlight={highlight} showCallouts={false} />);
    expect(chartMock.MockChart.instances).toHaveLength(1);
    expect(chart.update).toHaveBeenCalledTimes(3);
    expect(chart.update).toHaveBeenLastCalledWith('none');

    unmount();
    expect(chart.destroy).toHaveBeenCalledTimes(1);
  });
});
