import type { ChartConfiguration, ChartDataset, ChartOptions, TooltipItem } from 'chart.js/auto';
import { formatHoursForCard } from '../constants/cardCopy';
import type { CardTimeDisplay, ChartMetric } from '../types';
import i18n from '../i18n';
import { formatNumber } from './numberFormat';
import {
  CHART_COLORS,
  CHART_METRIC_COLORS,
  CHART_METRIC_FALLBACK_COLORS,
  hexToRgb,
  withAlpha,
} from '../theme/colors';

export type ChartAxisFamily = 'time' | 'pages' | 'characters' | 'volume' | 'count' | 'normalized';

export interface ChartSeriesData {
  labels: string[];
  values: number[];
}

export interface ChartDatasetSeries {
  metric: ChartMetric;
  label: string;
  values: number[];
  rawValues: number[];
  color: string;
  axisId: string;
  axisFamily: ChartAxisFamily;
}

export interface MultiChartSeriesData {
  labels: string[];
  datasets: ChartDatasetSeries[];
  normalized: boolean;
  language?: string;
  timeDisplay?: CardTimeDisplay;
}

export function getChartMetricLabel(metric: ChartMetric, language?: string): string {
  return i18n.t(`chart.metric.${metric}`, { lng: language });
}

function colorDistance(left: string, right: string): number {
  const a = hexToRgb(left);
  const b = hexToRgb(right);
  if (!a || !b) return 255;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

export function chartMetricColor(metric: ChartMetric, accentColor: string): string {
  let color = CHART_METRIC_COLORS[metric];
  if (colorDistance(color, accentColor) < 90) {
    const fallback = CHART_METRIC_FALLBACK_COLORS[metric];
    if (fallback) color = fallback;
  }
  return color;
}

export function axisFamilyForMetric(metric: ChartMetric): ChartAxisFamily {
  if (metric === 'time') return 'time';
  if (metric === 'pages') return 'pages';
  if (metric === 'characters') return 'characters';
  if (metric === 'volume') return 'volume';
  return 'count';
}

export function axisIdForFamily(family: ChartAxisFamily): string {
  return `axis-${family}`;
}

function axisTitleForFamily(
  family: ChartAxisFamily,
  volumeDisplayAs: 'pages' | 'chars',
  language?: string,
): string {
  const lng = language ? { lng: language } : undefined;
  if (family === 'normalized') return i18n.t('chart.axis.normalized', lng);
  if (family === 'time') return i18n.t('chart.axis.time', lng);
  if (family === 'pages') return i18n.t('chart.axis.pages', lng);
  if (family === 'characters') return i18n.t('chart.axis.characters', lng);
  if (family === 'volume') {
    return i18n.t(
      volumeDisplayAs === 'pages' ? 'chart.axis.combinedPages' : 'chart.axis.combinedCharacters',
      lng,
    );
  }
  return i18n.t('chart.axis.count', lng);
}

function formatAxisTick(
  family: ChartAxisFamily,
  value: string | number,
  language?: string,
): string {
  const numericValue = Number(value);
  if (family === 'normalized') return `${Math.round(numericValue)}%`;
  if (family === 'time') return `${Math.floor(numericValue)}h`;
  if (numericValue >= 1000) {
    return `${Math.round(numericValue / 100) / 10}k`;
  }
  return formatNumber(numericValue, language);
}

function formatChartTime(
  time: number,
  language?: string,
  timeDisplay: CardTimeDisplay = 'hours',
): string {
  const cardLanguage = language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  return formatHoursForCard(time, cardLanguage, 'words', timeDisplay);
}

function formatTooltipLabel(
  metricLabel: string,
  metric: ChartMetric,
  value: number,
  normalized: boolean,
  rawValue: number | undefined,
  language?: string,
  timeDisplay: CardTimeDisplay = 'hours',
): string {
  if (normalized) {
    const rawSuffix =
      rawValue == null
        ? ''
        : metric === 'time'
          ? ` (${formatChartTime(rawValue, language, timeDisplay)})`
          : ` (${formatNumber(rawValue, language)})`;
    return `${metricLabel}: ${Math.round(value)}%${rawSuffix}`;
  }
  if (metric === 'time') return `${metricLabel}: ${formatChartTime(value, language, timeDisplay)}`;
  return `${metricLabel}: ${formatNumber(value, language)}`;
}

const CHART_FONT_FAMILY = "'Outfit', 'Noto Sans JP', -apple-system, BlinkMacSystemFont, sans-serif";

function buildScaleOptions(
  series: MultiChartSeriesData,
  familiesInUse: ChartAxisFamily[],
  volumeDisplayAs: 'pages' | 'chars',
  language?: string,
): NonNullable<ChartOptions<'line'>['scales']> {
  const scales: NonNullable<ChartOptions<'line'>['scales']> = {
    x: {
      grid: { color: CHART_COLORS.grid },
      title: {
        display: true,
        text: i18n.t('chart.axis.marathon', language ? { lng: language } : undefined),
        color: CHART_COLORS.axisText,
      },
      ticks: { color: CHART_COLORS.axisText, maxRotation: 0, autoSkip: true },
      border: { color: CHART_COLORS.axisBorder },
    },
  };

  familiesInUse.forEach((family, index) => {
    const axisId = axisIdForFamily(family);
    const position = index % 2 === 0 ? 'left' : 'right';
    const sameSideIndex = Math.floor(index / 2);
    const familyDatasets = series.datasets.filter((dataset) => dataset.axisFamily === family);
    const axisColor =
      familyDatasets.length === 1
        ? familyDatasets[0]!.color
        : familyDatasets[0]?.color || CHART_COLORS.axisText;

    scales[axisId] = {
      type: 'linear',
      position,
      min: 0,
      beginAtZero: true,
      weight: Math.max(1, 4 - sameSideIndex),
      grid: {
        drawOnChartArea: index === 0,
        color: CHART_COLORS.grid,
      },
      border: { display: false },
      title: {
        display: true,
        text: axisTitleForFamily(family, volumeDisplayAs, language),
        color: axisColor,
        font: { family: CHART_FONT_FAMILY, weight: 700, size: 11 },
      },
      ticks: {
        color: axisColor,
        font: { family: CHART_FONT_FAMILY, weight: 600, size: 11 },
        maxTicksLimit: familiesInUse.length >= 4 ? 4 : 5,
        precision: family === 'normalized' || family === 'time' ? 0 : undefined,
        callback: (value) => formatAxisTick(family, value, language),
      },
    };
  });

  return scales;
}

function toChartDatasets(series: MultiChartSeriesData): ChartDataset<'line', number[]>[] {
  const dashPatterns: Array<number[] | undefined> = [
    undefined,
    [6, 4],
    [2, 3],
    [8, 3, 2, 3],
    [1, 2],
    [10, 4],
  ];

  return series.datasets.map((dataset, index) => ({
    label: dataset.label,
    data: dataset.values,
    yAxisID: dataset.axisId,
    borderColor: dataset.color,
    backgroundColor: (context) => {
      const { chart } = context;
      const area = chart.chartArea;
      const baseAlpha = series.datasets.length > 3 ? 0.12 : 0.24;
      if (!area) return withAlpha(dataset.color, baseAlpha);
      const gradient = chart.ctx.createLinearGradient(0, area.top, 0, area.bottom);
      gradient.addColorStop(0, withAlpha(dataset.color, baseAlpha));
      gradient.addColorStop(1, withAlpha(dataset.color, 0));
      return gradient;
    },
    borderWidth: 3,
    borderDash: dashPatterns[index % dashPatterns.length],
    tension: 0.35,
    fill: series.datasets.length <= 3,
    pointBackgroundColor: dataset.color,
    pointBorderColor: CHART_COLORS.pointBorder,
    pointBorderWidth: 2,
    pointRadius: 4,
    pointHoverRadius: 7,
    pointHitRadius: 16,
    pointHoverBorderWidth: 2,
  }));
}

export function buildLineChartConfig(
  series: MultiChartSeriesData,
  preferReducedMotion = false,
  volumeDisplayAs: 'pages' | 'chars' = 'chars',
): ChartConfiguration<'line'> {
  const familiesInUse = [...new Set(series.datasets.map((dataset) => dataset.axisFamily))];
  const language = series.language;

  return {
    type: 'line',
    data: {
      labels: series.labels,
      datasets: toChartDatasets(series),
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      layout: {
        padding: {
          left: familiesInUse.length > 2 ? 4 : 0,
          right: familiesInUse.length > 2 ? 4 : 0,
        },
      },
      animation: preferReducedMotion
        ? false
        : {
            duration: 420,
            easing: 'easeOutQuart',
          },
      interaction: { mode: 'index', intersect: false },
      scales: buildScaleOptions(series, familiesInUse, volumeDisplayAs, language),
      plugins: {
        legend: {
          display: series.datasets.length > 1,
          position: 'top',
          align: 'center',
          labels: {
            color: CHART_COLORS.legendText,
            usePointStyle: true,
            pointStyle: 'circle',
            padding: 16,
            font: { family: CHART_FONT_FAMILY, size: 12, weight: 600 },
          },
        },
        tooltip: {
          backgroundColor: CHART_COLORS.tooltipBackground,
          titleColor: CHART_COLORS.tooltipTitle,
          bodyColor: CHART_COLORS.tooltipBody,
          borderColor: CHART_COLORS.tooltipBorder,
          borderWidth: 1,
          cornerRadius: 10,
          padding: 12,
          titleFont: { family: CHART_FONT_FAMILY, size: 13, weight: 700 },
          bodyFont: { family: CHART_FONT_FAMILY, size: 12, weight: 600 },
          callbacks: {
            label: (context: TooltipItem<'line'>) => {
              const datasetSeries = series.datasets[context.datasetIndex];
              if (!datasetSeries) return '';
              const pointIndex = context.dataIndex;
              return formatTooltipLabel(
                datasetSeries.label,
                datasetSeries.metric,
                context.parsed.y ?? 0,
                series.normalized,
                datasetSeries.rawValues[pointIndex],
                language,
                series.timeDisplay,
              );
            },
          },
        },
      },
    } as ChartOptions<'line'>,
  };
}

export function updateLineChart(
  chart: import('chart.js/auto').Chart<'line'>,
  series: MultiChartSeriesData,
  preferReducedMotion = false,
  volumeDisplayAs: 'pages' | 'chars' = 'chars',
) {
  const nextConfig = buildLineChartConfig(series, preferReducedMotion, volumeDisplayAs);
  chart.data.labels = nextConfig.data.labels;
  chart.data.datasets = nextConfig.data.datasets;
  chart.options.scales = nextConfig.options?.scales;
  chart.options.plugins = nextConfig.options?.plugins;
  chart.options.animation = nextConfig.options?.animation;
  chart.options.layout = nextConfig.options?.layout;
  chart.update(preferReducedMotion ? 'none' : undefined);
}

export function normalizeSeriesValues(values: number[]): number[] {
  const baseline = values.find((value) => value !== 0) ?? 0;
  if (baseline === 0) return values.map(() => 0);
  return values.map((value) => (value / baseline) * 100);
}
