import type { Chart, ChartConfiguration, Plugin, TooltipItem } from 'chart.js/auto';
import { CHART_COLORS, COLORS, withAlpha } from '../theme/colors';

export interface ReadingBreakdownChartSlice {
  id: string;
  label: string;
  value: number;
  valueText: string;
  percentText: string;
  color: string;
  tooltipTitle: string;
  tooltipLines: string[];
}

export interface ReadingBreakdownChartHighlight {
  parentSliceId: string;
  label: string;
  value: number;
  valueText: string;
  percentText: string;
  /** Start of the highlighted wedge as a fraction (0–1) of the parent slice. */
  startFraction: number;
  /** Width of the highlighted wedge as a fraction (0–1) of the parent slice. */
  spanFraction: number;
}

export interface ArcAngles {
  startAngle: number;
  endAngle: number;
}

export interface ReadingBreakdownChartHighlightState {
  current: ReadingBreakdownChartHighlight | null;
}

export interface ReadingBreakdownChartRuntimeState {
  slices: ReadingBreakdownChartSlice[];
  highlightState: ReadingBreakdownChartHighlightState;
  showCallouts: boolean;
  onSliceClick?: (sliceId: string) => void;
}

export function createReadingBreakdownChartRuntimeState(
  slices: ReadingBreakdownChartSlice[],
  highlightState: ReadingBreakdownChartHighlightState = { current: null },
  showCallouts = true,
  onSliceClick?: (sliceId: string) => void,
): ReadingBreakdownChartRuntimeState {
  return { slices, highlightState, showCallouts, onSliceClick };
}

const FONT_FAMILY = "'Outfit', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif";

interface PieArcGeometry {
  x: number;
  y: number;
  outerRadius: number;
  startAngle: number;
  endAngle: number;
}

interface LabelLayout {
  slice: ReadingBreakdownChartSlice;
  arc: PieArcGeometry;
  side: 1 | -1;
  anchorX: number;
  anchorY: number;
  y: number;
  lines: string[];
}

function resolveLabelPositions(
  labels: LabelLayout[],
  area: { top: number; bottom: number },
  compact: boolean,
): void {
  const gap = compact ? 49 : 46;
  const minY = area.top + (compact ? 19 : 16);
  const maxY = area.bottom - (compact ? 19 : 16);

  const groups: [LabelLayout[], LabelLayout[]] = [
    labels.filter((label) => label.side === 1),
    labels.filter((label) => label.side === -1),
  ];

  for (const group of groups) {
    if (group.length === 0) continue;

    for (let index = 0; index < group.length; index += 1) {
      const previous = group[index - 1];
      group[index].y =
        previous == null
          ? Math.max(minY, group[index].y)
          : Math.max(group[index].y, previous.y + gap);
    }

    const last = group[group.length - 1];
    if (last.y > maxY) {
      last.y = maxY;
      for (let index = group.length - 2; index >= 0; index -= 1) {
        group[index].y = Math.min(group[index].y, group[index + 1].y - gap);
      }
    }

    if (group[0].y < minY) {
      group[0].y = minY;
      for (let index = 1; index < group.length; index += 1) {
        group[index].y = Math.max(group[index].y, group[index - 1].y + gap);
      }
    }
  }
}

function drawCalloutLabels(
  chart: {
    ctx: CanvasRenderingContext2D;
    width: number;
    chartArea: { top: number; bottom: number };
    getDatasetMeta: (index: number) => { data: unknown[] };
  },
  slices: ReadingBreakdownChartSlice[],
): void {
  const arcs = chart.getDatasetMeta(0).data as PieArcGeometry[];
  if (arcs.length === 0) return;

  const compact = chart.width < 500;
  const titleFont = `700 ${compact ? 10 : 12}px ${FONT_FAMILY}`;
  const valueFont = `600 ${compact ? 10 : 11}px ${FONT_FAMILY}`;
  const lineHeight = compact ? 13 : 16;

  const labels: LabelLayout[] = [];
  arcs.forEach((arc, index) => {
    const slice = slices[index];
    if (!slice) return;

    const middleAngle = (arc.startAngle + arc.endAngle) / 2;
    const cosine = Math.cos(middleAngle);
    const sine = Math.sin(middleAngle);
    const singleSlice = slices.length === 1;

    const side: 1 | -1 = singleSlice || cosine >= 0 ? 1 : -1;
    const anchorX = singleSlice ? arc.x + arc.outerRadius : arc.x + cosine * (arc.outerRadius + 2);
    const anchorY = singleSlice ? arc.y : arc.y + sine * (arc.outerRadius + 2);
    const desiredY = singleSlice ? arc.y : arc.y + sine * (arc.outerRadius + 18);

    labels.push({
      slice,
      arc,
      side,
      anchorX,
      anchorY,
      y: desiredY,
      lines: compact
        ? [slice.label, slice.valueText, slice.percentText]
        : [slice.label, `${slice.valueText} · ${slice.percentText}`],
    });
  });

  // Place labels top-to-bottom on each side so leader lines fan out instead of crossing.
  labels.sort((left, right) => left.y - right.y);
  resolveLabelPositions(labels, chart.chartArea, compact);

  const ctx = chart.ctx;
  ctx.save();
  ctx.textBaseline = 'middle';

  for (const label of labels) {
    const { arc, slice, side, y, lines } = label;
    const elbowX = arc.x + side * (arc.outerRadius + 8);
    const lineEndX = arc.x + side * (arc.outerRadius + 12);
    const textX = arc.x + side * (arc.outerRadius + 18);

    ctx.beginPath();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = slice.color;
    ctx.moveTo(label.anchorX, label.anchorY);
    ctx.lineTo(elbowX, y);
    ctx.lineTo(lineEndX, y);
    ctx.stroke();

    ctx.textAlign = side === 1 ? 'left' : 'right';
    const startY = y - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      ctx.font = index === 0 ? titleFont : valueFont;
      ctx.fillStyle = index === 0 ? COLORS.textPrimary : COLORS.textSecondary;
      ctx.fillText(line, textX, startY + index * lineHeight);
    });
  }

  ctx.restore();
}

/**
 * Map a title's stored position within its parent slice onto the actual arc
 * angles so different titles highlight different parts of the same slice.
 */
export function getReadingBreakdownHighlightAngles(
  arc: Pick<ArcAngles, 'startAngle' | 'endAngle'>,
  highlight: Pick<ReadingBreakdownChartHighlight, 'startFraction' | 'spanFraction'>,
): ArcAngles {
  const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
  const sliceSpan = arc.endAngle - arc.startAngle;
  const startAngle = arc.startAngle + sliceSpan * clamp01(highlight.startFraction);
  const endAngle = startAngle + sliceSpan * clamp01(highlight.spanFraction);
  return { startAngle, endAngle };
}

function drawHighlight(
  chart: {
    ctx: CanvasRenderingContext2D;
    getDatasetMeta: (index: number) => { data: unknown[] };
  },
  slices: ReadingBreakdownChartSlice[],
  highlight: ReadingBreakdownChartHighlight | null,
): void {
  if (!highlight) return;

  const sliceIndex = slices.findIndex((slice) => slice.id === highlight.parentSliceId);
  if (sliceIndex < 0) return;
  const slice = slices[sliceIndex];
  if (!slice || slice.value <= 0) return;

  const arc = (chart.getDatasetMeta(0).data as PieArcGeometry[])[sliceIndex];
  if (!arc) return;

  const { startAngle: start, endAngle: end } = getReadingBreakdownHighlightAngles(arc, highlight);
  if (end <= start) return;

  const { ctx } = chart;
  const { x, y, outerRadius } = arc;

  ctx.save();

  // Dim everything else inside the pie so the source's portion stands out.
  ctx.beginPath();
  ctx.arc(x, y, outerRadius + 8, 0, Math.PI * 2);
  ctx.moveTo(x, y);
  ctx.arc(x, y, outerRadius, start, end);
  ctx.closePath();
  ctx.fillStyle = withAlpha(COLORS.bg, 0.62);
  ctx.fill('evenodd');

  // Brighten the selected source's wedge and outline it.
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, outerRadius, start, end);
  ctx.closePath();
  ctx.fillStyle = withAlpha(COLORS.white, 0.22);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = COLORS.white;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x, y, outerRadius + 4, start, end);
  ctx.lineCap = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = COLORS.white;
  ctx.stroke();

  ctx.restore();
}

function createCalloutPlugin(state: ReadingBreakdownChartRuntimeState): Plugin<'pie'> {
  return {
    id: 'readingBreakdownCallouts',
    beforeLayout(chart) {
      if (!chart.options.layout) return;
      if (!state.showCallouts) {
        chart.options.layout.padding = { top: 10, bottom: 10, left: 10, right: 10 };
        return;
      }
      const side = Math.min(160, Math.max(88, chart.width * 0.29));
      chart.options.layout.padding = { top: 14, bottom: 14, left: side, right: side };
    },
    afterDatasetsDraw(chart) {
      drawHighlight(chart, state.slices, state.highlightState.current);
      if (state.showCallouts) drawCalloutLabels(chart, state.slices);
    },
  };
}

export function buildReadingBreakdownChartConfig(
  slices: ReadingBreakdownChartSlice[],
  preferReducedMotion = false,
  highlightState: ReadingBreakdownChartHighlightState = { current: null },
  showCallouts = true,
  onSliceClick?: (sliceId: string) => void,
): ChartConfiguration<'pie'> {
  return buildReadingBreakdownChartConfigForState(
    createReadingBreakdownChartRuntimeState(slices, highlightState, showCallouts, onSliceClick),
    preferReducedMotion,
  );
}

export function buildReadingBreakdownChartConfigForState(
  state: ReadingBreakdownChartRuntimeState,
  preferReducedMotion = false,
): ChartConfiguration<'pie'> {
  return {
    type: 'pie',
    data: {
      labels: state.slices.map((slice) => slice.label),
      datasets: [
        {
          data: state.slices.map((slice) => slice.value),
          backgroundColor: state.slices.map((slice) => slice.color),
          borderColor: COLORS.surface,
          borderWidth: 2,
          hoverBorderColor: COLORS.surface,
          hoverOffset: 7,
        },
      ],
    },
    plugins: [createCalloutPlugin(state)],
    options: {
      responsive: true,
      maintainAspectRatio: false,
      onClick: (_event, elements) => {
        if (!state.onSliceClick) return;
        const index = elements[0]?.index;
        const slice = index == null ? undefined : state.slices[index];
        if (slice) state.onSliceClick(slice.id);
      },
      onHover: (event, elements) => {
        const target = event.native?.target as HTMLCanvasElement | null | undefined;
        if (target) {
          target.style.cursor = elements.length > 0 && state.onSliceClick ? 'pointer' : 'default';
        }
      },
      layout: {
        padding: state.showCallouts
          ? { top: 14, bottom: 14, left: 120, right: 120 }
          : { top: 10, bottom: 10, left: 10, right: 10 },
      },
      animation: preferReducedMotion
        ? false
        : {
            duration: 500,
            easing: 'easeOutQuart',
          },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: CHART_COLORS.tooltipBackground,
          titleColor: CHART_COLORS.tooltipTitle,
          bodyColor: CHART_COLORS.tooltipBody,
          borderColor: CHART_COLORS.tooltipBorder,
          borderWidth: 1,
          cornerRadius: 10,
          padding: 12,
          titleFont: { family: FONT_FAMILY, size: 13, weight: 700 },
          bodyFont: { family: FONT_FAMILY, size: 12, weight: 600 },
          callbacks: {
            title: (items: TooltipItem<'pie'>[]) => {
              const slice = state.slices[items[0]?.dataIndex ?? -1];
              return slice?.tooltipTitle ?? '';
            },
            label: (context: TooltipItem<'pie'>) => {
              const slice = state.slices[context.dataIndex];
              return slice?.tooltipLines ?? '';
            },
          },
        },
      },
    },
  };
}

/**
 * Update an existing pie chart in place without replaying its entry animation.
 * The callout/highlight plugin reads the same mutable runtime state object.
 */
export function syncReadingBreakdownChartData(
  chart: Chart<'pie'>,
  state: ReadingBreakdownChartRuntimeState,
): void {
  chart.data.labels = state.slices.map((slice) => slice.label);
  const dataset = chart.data.datasets[0];
  if (dataset) {
    dataset.data = state.slices.map((slice) => slice.value);
    dataset.backgroundColor = state.slices.map((slice) => slice.color);
  }
  chart.update('none');
}
