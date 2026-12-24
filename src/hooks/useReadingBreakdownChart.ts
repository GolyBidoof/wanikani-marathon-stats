import { useEffect, useLayoutEffect, useRef } from 'react';
import { Chart } from 'chart.js/auto';
import {
  buildReadingBreakdownChartConfigForState,
  createReadingBreakdownChartRuntimeState,
  syncReadingBreakdownChartData,
  type ReadingBreakdownChartHighlight,
  type ReadingBreakdownChartRuntimeState,
  type ReadingBreakdownChartSlice,
} from '../utils/readingBreakdownChart';

const MAX_LAYOUT_RETRIES = 8;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

interface AppliedChartState {
  slices: ReadingBreakdownChartSlice[];
  showCallouts: boolean;
  highlight: ReadingBreakdownChartHighlight | null;
}

export function useReadingBreakdownChart({
  slices,
  scope,
  enabled,
  highlight = null,
  showCallouts = true,
  onSliceClick,
}: {
  slices: ReadingBreakdownChartSlice[];
  scope: string;
  enabled: boolean;
  highlight?: ReadingBreakdownChartHighlight | null;
  showCallouts?: boolean;
  onSliceClick?: (sliceId: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart<'pie'> | null>(null);
  const runtimeRef = useRef<ReadingBreakdownChartRuntimeState>(
    createReadingBreakdownChartRuntimeState(
      slices,
      { current: highlight },
      showCallouts,
      onSliceClick,
    ),
  );
  const appliedRef = useRef<AppliedChartState | null>(null);

  runtimeRef.current.slices = slices;
  runtimeRef.current.highlightState.current = highlight;
  runtimeRef.current.showCallouts = showCallouts;
  runtimeRef.current.onSliceClick = onSliceClick;

  useLayoutEffect(() => {
    if (!enabled) {
      chartRef.current?.destroy();
      chartRef.current = null;
      appliedRef.current = null;
      return;
    }

    let retryFrame = 0;
    let resizeObserver: ResizeObserver | null = null;
    let cancelled = false;
    const reducedMotion = prefersReducedMotion();

    const createChart = (context: CanvasRenderingContext2D) => {
      chartRef.current?.destroy();
      const runtime = runtimeRef.current;
      chartRef.current = new Chart(
        context,
        buildReadingBreakdownChartConfigForState(runtime, reducedMotion),
      );
      appliedRef.current = {
        slices: runtime.slices,
        showCallouts: runtime.showCallouts,
        highlight: runtime.highlightState.current,
      };
      chartRef.current.resize();
      chartRef.current.update(reducedMotion ? 'none' : undefined);
    };

    const syncChart = () => {
      if (cancelled) return;

      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas || container.clientWidth === 0 || container.clientHeight === 0) {
        if (retryFrame < MAX_LAYOUT_RETRIES) {
          retryFrame += 1;
          requestAnimationFrame(syncChart);
        }
        return;
      }

      const context = canvas.getContext('2d');
      if (!context) return;

      if (!chartRef.current || chartRef.current.canvas !== canvas) {
        createChart(context);
        return;
      }

      const runtime = runtimeRef.current;
      const applied = appliedRef.current;
      if (
        !applied ||
        applied.slices !== runtime.slices ||
        applied.showCallouts !== runtime.showCallouts
      ) {
        syncReadingBreakdownChartData(chartRef.current, runtime);
        appliedRef.current = {
          slices: runtime.slices,
          showCallouts: runtime.showCallouts,
          highlight: runtime.highlightState.current,
        };
        return;
      }

      chartRef.current.resize();
    };

    syncChart();

    const container = containerRef.current;
    if (container && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        const chart = chartRef.current;
        if (!chart) {
          syncChart();
          return;
        }
        chart.resize();
        chart.update('none');
      });
      resizeObserver.observe(container);
    }

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      chartRef.current?.destroy();
      chartRef.current = null;
      appliedRef.current = null;
    };
  }, [enabled]);

  useLayoutEffect(() => {
    const chart = chartRef.current;
    if (!chart || !enabled) return;

    const runtime = runtimeRef.current;
    const applied = appliedRef.current;
    if (
      applied &&
      applied.slices === runtime.slices &&
      applied.showCallouts === runtime.showCallouts
    ) {
      return;
    }

    syncReadingBreakdownChartData(chart, runtime);
    appliedRef.current = {
      slices: runtime.slices,
      showCallouts: runtime.showCallouts,
      highlight: runtime.highlightState.current,
    };
  }, [slices, scope, showCallouts, enabled]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    const runtime = runtimeRef.current;
    if (appliedRef.current?.highlight === runtime.highlightState.current) return;

    chart.draw();
    if (appliedRef.current) {
      appliedRef.current.highlight = runtime.highlightState.current;
    }
  }, [highlight]);

  return { containerRef, canvasRef };
}
