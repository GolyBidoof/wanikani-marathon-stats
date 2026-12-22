import { CANVAS_LAYOUT, seasonEmojis } from '../constants';
import {
  cardCopy,
  formatHoursForCard,
  formatSeasonLabel,
  formatCardTitle,
  formatCardNumber,
  formatSidebarYear,
} from '../constants/cardCopy';
import { getMarathonOrder, parseTimeToHours } from './helpers';
import { findUserEntry } from './statsQueries';
import {
  getUnifiedVolume,
  isVolumeConversionActive,
  metricsOrderForConversion,
} from './volumeConversion';
import type {
  AllStats,
  CardLanguage,
  JaCardNumberStyle,
  MetricName,
  SummaryMetricName,
  NicknameCase,
  VolumeConversionConfig,
} from '../types';

export interface SummaryCardState {
  name: string;
  time: number;
  count: number;
  pages: number;
  chars: number;
  volume: number | null;
  sources: number;
  history: string[];
  /** Resolved badge characters; empty when the reader has no text badge. */
  emoji: string[];
  /** Local badge image (relative to public/), used instead of a character. */
  emojiImage: string | null;
}

export interface SummaryDrawContext {
  state: SummaryCardState;
  currentQuery: string;
  accentColor: string;
  sortMode: string;
  showHistory: boolean;
  enabledMetrics: Set<MetricName>;
  metricsOrder: MetricName[];
  enabledSummaryMetrics: Set<SummaryMetricName>;
  summaryMetricsOrder: SummaryMetricName[];
  /** Local art for each badge slot, in draw order. */
  badgeImagePaths: string[];
  /** Name for the badge in screen-reader text, e.g. "ram" or "trunky rolling". */
  badgeLabel: string | null;
  excludedMarathons: Set<string>;
  allStats: AllStats;
  cardLanguage: CardLanguage;
  cardNicknameCase: NicknameCase;
  cardJaNumberStyle: JaCardNumberStyle;
  cardRoundNumbers: boolean;
  cardShowEmoji: boolean;
  volumeConversion: VolumeConversionConfig;
}

function withJapaneseFonts(font: string, language: CardLanguage): string {
  if (language === 'en') return font;
  return font.replace(
    'Outfit, Open Sans, sans-serif',
    "Outfit, 'Hiragino Sans', 'Noto Sans JP', sans-serif",
  );
}

function getSidebarHeaderLabel(
  allStats: AllStats,
  excluded: Set<string>,
  language: CardLanguage,
  jaNumberStyle: JaCardNumberStyle,
) {
  const copy = cardCopy[language];
  const allMarathons = getMarathonOrder(allStats);
  const includedMarathons = allMarathons.filter((marathon) => !excluded.has(marathon));

  if (includedMarathons.length === 0) return copy.sidebarNone;
  if (includedMarathons.length === allMarathons.length) return copy.sidebarAllTime;

  const recentMarathons = allMarathons.slice(-4);
  if (
    includedMarathons.length === 4 &&
    includedMarathons.every((m) => recentMarathons.includes(m))
  ) {
    return copy.sidebarPastYear;
  }

  const years = includedMarathons.map((marathon) => marathon.split(' ').pop()!);
  const uniqueYears = [...new Set(years)];
  if (uniqueYears.length === 1) {
    const year = uniqueYears[0];
    const yearMarathons = allMarathons.filter((marathon) => marathon.endsWith(year));
    if (includedMarathons.length === yearMarathons.length) {
      return language === 'ja' ? formatSidebarYear(year, jaNumberStyle) : `YEAR ${year}`;
    }
  }

  return copy.sidebarManual;
}

function drawBackgroundImage(
  canvasCtx: CanvasRenderingContext2D,
  bgImage: CanvasImageSource | null,
) {
  if (!bgImage || !('width' in bgImage) || !('height' in bgImage)) return;

  const bgWidth = (bgImage as HTMLCanvasElement).width;
  const bgHeight = (bgImage as HTMLCanvasElement).height;
  if (bgWidth <= 0 || bgHeight <= 0) return;

  const imageRatio = bgWidth / bgHeight;
  const canvasRatio = CANVAS_LAYOUT.width / CANVAS_LAYOUT.height;
  let drawWidth: number;
  let drawHeight: number;
  let offsetX: number;
  let offsetY: number;

  if (imageRatio > canvasRatio) {
    drawHeight = CANVAS_LAYOUT.height;
    drawWidth = bgWidth * (CANVAS_LAYOUT.height / bgHeight);
    offsetX = (CANVAS_LAYOUT.width - drawWidth) / 2;
    offsetY = 0;
  } else {
    drawWidth = CANVAS_LAYOUT.width;
    drawHeight = bgHeight * (CANVAS_LAYOUT.width / bgWidth);
    offsetX = 0;
    offsetY = (CANVAS_LAYOUT.height - drawHeight) / 2;
  }

  canvasCtx.drawImage(
    bgImage,
    Math.round(offsetX),
    Math.round(offsetY),
    Math.round(drawWidth),
    Math.round(drawHeight),
  );
}

function drawCardChrome(canvasCtx: CanvasRenderingContext2D, accentColor: string) {
  const gradient = canvasCtx.createLinearGradient(0, 0, CANVAS_LAYOUT.width, 0);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.25)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0.65)');
  canvasCtx.fillStyle = gradient;
  canvasCtx.fillRect(0, 0, CANVAS_LAYOUT.width, CANVAS_LAYOUT.height);

  canvasCtx.shadowColor = 'rgba(0, 0, 0, 1)';
  canvasCtx.shadowBlur = 12;
  canvasCtx.shadowOffsetY = 2;
  canvasCtx.strokeStyle = accentColor;
  canvasCtx.lineWidth = CANVAS_LAYOUT.borderWidth;
  canvasCtx.strokeRect(
    CANVAS_LAYOUT.borderInset,
    CANVAS_LAYOUT.borderInset,
    CANVAS_LAYOUT.width - CANVAS_LAYOUT.borderInset * 2,
    CANVAS_LAYOUT.height - CANVAS_LAYOUT.borderInset * 2,
  );
}

/** Draws the title and reports how wide it ended up, so the badge can follow it. */
function drawHeaderSection(canvasCtx: CanvasRenderingContext2D, ctx: SummaryDrawContext): number {
  const { state, currentQuery, cardLanguage, cardNicknameCase, cardJaNumberStyle } = ctx;
  const copy = cardCopy[cardLanguage];

  canvasCtx.textAlign = 'left';
  canvasCtx.textBaseline = 'alphabetic';
  canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontTitle, cardLanguage);
  canvasCtx.fillStyle = '#ffffff';
  const title = formatCardTitle(
    state.name,
    cardLanguage,
    Boolean(currentQuery),
    cardNicknameCase,
    cardJaNumberStyle,
  );
  canvasCtx.fillText(title, CANVAS_LAYOUT.leftX, CANVAS_LAYOUT.titleBaselineY);
  const titleWidth = canvasCtx.measureText(title).width;

  canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontTagline, cardLanguage);
  canvasCtx.shadowColor = 'rgba(0, 0, 0, 0.9)';
  canvasCtx.shadowBlur = 4;
  canvasCtx.shadowOffsetY = 1;
  canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  canvasCtx.fillText(copy.tagline, CANVAS_LAYOUT.leftX, CANVAS_LAYOUT.taglineBaselineY);

  return titleWidth;
}

function drawCenterTime(canvasCtx: CanvasRenderingContext2D, ctx: SummaryDrawContext) {
  const { state, cardLanguage, cardJaNumberStyle, accentColor, enabledSummaryMetrics } = ctx;
  const copy = cardCopy[cardLanguage];
  const showAverage = enabledSummaryMetrics.has('avgTime') && state.count > 0 && state.time > 0;
  const averageHours = showAverage ? state.time / state.count : 0;

  // Nudge the hero time up slightly when the average line is present.
  const timeY = showAverage ? 212 : 220;
  const labelY = showAverage ? 242 : 250;

  canvasCtx.textAlign = 'center';
  canvasCtx.shadowBlur = 15;
  canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontTimeBig, cardLanguage);
  canvasCtx.fillStyle = '#ffffff';
  canvasCtx.fillText(
    formatHoursForCard(state.time, cardLanguage, cardJaNumberStyle),
    CANVAS_LAYOUT.width / 2,
    timeY,
  );

  canvasCtx.shadowBlur = 5;
  canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontTimeSub, cardLanguage);
  canvasCtx.fillStyle = accentColor;
  canvasCtx.fillText(copy.totalTimeRead, CANVAS_LAYOUT.width / 2, labelY);

  if (showAverage) {
    canvasCtx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    canvasCtx.shadowBlur = 4;
    canvasCtx.shadowOffsetY = 1;
    canvasCtx.font = withJapaneseFonts('600 15px Outfit, Open Sans, sans-serif', cardLanguage);
    canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    canvasCtx.fillText(
      `${copy.averageTime} ${formatHoursForCard(averageHours, cardLanguage, cardJaNumberStyle)}`,
      CANVAS_LAYOUT.width / 2,
      268,
    );
  }
}

function drawStatsRow(canvasCtx: CanvasRenderingContext2D, ctx: SummaryDrawContext) {
  const {
    state,
    currentQuery,
    cardLanguage,
    cardJaNumberStyle,
    cardRoundNumbers,
    enabledSummaryMetrics,
    summaryMetricsOrder,
    volumeConversion,
  } = ctx;
  const copy = cardCopy[cardLanguage];
  const useVolume = isVolumeConversionActive(volumeConversion, Boolean(currentQuery));
  const effectiveOrder = metricsOrderForConversion(
    summaryMetricsOrder,
    useVolume,
  ) as SummaryMetricName[];

  const formatValue = (value: number) =>
    value > 0 ? formatCardNumber(value, cardLanguage, cardJaNumberStyle, cardRoundNumbers) : '–';

  const stats: Array<{ label: string; value: string }> = [
    {
      label: currentQuery ? copy.marathons : copy.participants,
      value: formatValue(state.count),
    },
  ];

  for (const metric of effectiveOrder) {
    if (!enabledSummaryMetrics.has(metric)) continue;
    if (metric === 'avgTime') continue;
    if (metric === 'pages') stats.push({ label: copy.pages, value: formatValue(state.pages) });
    if (metric === 'chars') stats.push({ label: copy.chars, value: formatValue(state.chars) });
    if (metric === 'volume' && useVolume) {
      stats.push({
        label: volumeConversion.displayAs === 'pages' ? copy.volumePages : copy.volumeChars,
        value: formatValue(state.volume ?? 0),
      });
    }
    if (metric === 'sources') {
      stats.push({ label: copy.sources, value: formatValue(state.sources) });
    }
  }

  const columnDivisor = stats.length + 1;
  const columnSpacing = CANVAS_LAYOUT.width / columnDivisor;
  stats.forEach((stat, index) => {
    const x = columnSpacing * (index + 1);
    canvasCtx.fillStyle = '#ffffff';
    canvasCtx.shadowBlur = 6;
    canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontStatValue, cardLanguage);
    canvasCtx.fillText(stat.value, x, CANVAS_LAYOUT.statY);
    canvasCtx.shadowColor = 'rgba(0, 0, 0, 0.9)';
    canvasCtx.shadowBlur = 4;
    canvasCtx.shadowOffsetY = 1;
    canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontStatLabel, cardLanguage);
    canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    canvasCtx.fillText(stat.label, x, CANVAS_LAYOUT.statY + 18);
  });
}

/** Just past the name, outlined along its own silhouette so it reads on any background. */
function drawEmojiBadge(
  canvasCtx: CanvasRenderingContext2D,
  ctx: SummaryDrawContext,
  badgeImages: Array<CanvasImageSource | null>,
  titleWidth: number,
) {
  const { state, cardShowEmoji } = ctx;
  if (!cardShowEmoji) return;

  const slots: Array<{ char: string | null; image: CanvasImageSource | null }> = [];
  if (state.emojiImage) {
    slots.push({ char: null, image: badgeImages[0] ?? null });
  } else {
    state.emoji.forEach((char, index) => slots.push({ char, image: badgeImages[index] ?? null }));
  }
  if (slots.length === 0) return;

  const { leftX, badgeGapX, badgeSlotSize, badgeSlotGap, badgeCenterOffsetY } = CANVAS_LAYOUT;
  const startX = leftX + titleWidth + badgeGapX;
  const centerY = CANVAS_LAYOUT.titleBaselineY + badgeCenterOffsetY;

  canvasCtx.save();
  canvasCtx.textAlign = 'center';
  canvasCtx.textBaseline = 'middle';
  canvasCtx.font = CANVAS_LAYOUT.fontBadge;
  // The badge manages its own shadow; earlier sections leave one behind.
  canvasCtx.shadowColor = 'transparent';
  canvasCtx.shadowBlur = 0;
  canvasCtx.shadowOffsetX = 0;
  canvasCtx.shadowOffsetY = 0;

  slots.forEach((slot, index) => {
    const centerX = startX + index * (badgeSlotSize + badgeSlotGap) + badgeSlotSize / 2;

    if (slot.image) {
      const image = slot.image as HTMLImageElement;
      const sourceWidth = image.naturalWidth || 1;
      const sourceHeight = image.naturalHeight || 1;
      const scale = Math.min(badgeSlotSize / sourceWidth, badgeSlotSize / sourceHeight);
      const drawWidth = sourceWidth * scale;
      const drawHeight = sourceHeight * scale;
      const drawX = centerX - drawWidth / 2;
      const drawY = centerY - drawHeight / 2;

      const outline = badgeOutline(image, CANVAS_LAYOUT.badgeOutlineColor);
      if (outline) {
        for (const [offsetX, offsetY] of BADGE_OUTLINE_OFFSETS) {
          canvasCtx.drawImage(
            outline,
            drawX + offsetX * CANVAS_LAYOUT.badgeOutlineWidth,
            drawY + offsetY * CANVAS_LAYOUT.badgeOutlineWidth,
            drawWidth,
            drawHeight,
          );
        }
      }

      canvasCtx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
      return;
    }

    // Fallback while the vendored glyph loads (or if its asset is missing).
    if (slot.char) {
      canvasCtx.shadowColor = CANVAS_LAYOUT.badgeOutlineColor;
      canvasCtx.shadowBlur = 6;
      canvasCtx.fillStyle = '#ffffff';
      canvasCtx.fillText(slot.char, centerX, centerY);
      canvasCtx.shadowBlur = 0;
    }
  });

  canvasCtx.restore();
}

const BADGE_OUTLINE_OFFSETS: Array<[number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const badgeOutlineCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function badgeOutline(image: HTMLImageElement, color: string): HTMLCanvasElement | null {
  const cached = badgeOutlineCache.get(image);
  if (cached) return cached;

  const width = image.naturalWidth;
  const height = image.naturalHeight;
  if (width <= 0 || height <= 0) return null;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) return null;

  context.drawImage(image, 0, 0, width, height);
  context.globalCompositeOperation = 'source-in';
  context.fillStyle = color;
  context.fillRect(0, 0, width, height);

  badgeOutlineCache.set(image, canvas);
  return canvas;
}

function buildHistoryMetricLine(marathonName: string, ctx: SummaryDrawContext): string {
  const {
    allStats,
    currentQuery,
    cardLanguage,
    cardJaNumberStyle,
    cardRoundNumbers,
    metricsOrder,
    enabledMetrics,
    volumeConversion,
  } = ctx;
  const copy = cardCopy[cardLanguage];
  const entry = findUserEntry(allStats, marathonName, currentQuery);
  if (!entry) return '';

  const numberOptions = { jaNumberStyle: cardJaNumberStyle, roundNumbers: cardRoundNumbers };
  const useVolume = isVolumeConversionActive(volumeConversion, Boolean(currentQuery));
  const effectiveOrder = metricsOrderForConversion(metricsOrder, useVolume) as MetricName[];
  const parts: string[] = [];

  for (const metric of effectiveOrder) {
    if (!enabledMetrics.has(metric)) continue;

    if (metric === 'time' && entry.time) {
      parts.push(formatHoursForCard(parseTimeToHours(entry.time), cardLanguage, cardJaNumberStyle));
    } else if (metric === 'volume' && useVolume) {
      const volume = getUnifiedVolume(
        parseInt(String(entry.pages)) || 0,
        parseInt(String(entry.characters)) || 0,
        volumeConversion.displayAs,
        volumeConversion.charsPerPage,
      );
      if (volume > 0) {
        const unit =
          volumeConversion.displayAs === 'pages'
            ? copy.pagesUnit(volume, numberOptions)
            : copy.charsUnit(volume, numberOptions);
        parts.push(unit);
      }
    } else if (metric === 'pages' && entry.pages) {
      parts.push(copy.pagesUnit(parseInt(String(entry.pages)) || 0, numberOptions));
    } else if (metric === 'chars' && entry.characters) {
      parts.push(copy.charsUnit(parseInt(String(entry.characters)) || 0, numberOptions));
    } else if (metric === 'sources' && entry.sources) {
      parts.push(copy.sourcesUnit(parseInt(String(entry.sources)) || 0, numberOptions));
    }
  }

  return parts.join(' • ');
}

function drawHistorySidebar(canvasCtx: CanvasRenderingContext2D, ctx: SummaryDrawContext) {
  const {
    state,
    sortMode,
    showHistory,
    currentQuery,
    allStats,
    excludedMarathons,
    cardLanguage,
    cardJaNumberStyle,
    metricsOrder,
    enabledMetrics,
    accentColor,
    volumeConversion,
  } = ctx;

  if (!showHistory || state.history.length === 0 || !currentQuery) return;

  const useVolume = isVolumeConversionActive(volumeConversion, Boolean(currentQuery));
  const effectiveOrder = metricsOrderForConversion(metricsOrder, useVolume) as MetricName[];

  canvasCtx.textAlign = 'right';
  canvasCtx.shadowBlur = 0;
  let yPosition = CANVAS_LAYOUT.historyYStart;

  canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontHistoryHeader, cardLanguage);
  canvasCtx.fillStyle = accentColor;
  canvasCtx.fillText(
    getSidebarHeaderLabel(allStats, excludedMarathons, cardLanguage, cardJaNumberStyle),
    CANVAS_LAYOUT.rightX,
    yPosition,
  );
  yPosition += 18;

  const showingMetrics = effectiveOrder.some((metric) => enabledMetrics.has(metric));
  const lineHeight = showingMetrics ? 24 : 16;
  const displayLimit = showingMetrics ? 9 : 15;
  const isTruncated = state.history.length > displayLimit;
  const visibleHistory =
    isTruncated && sortMode === 'chrono'
      ? state.history.slice(-displayLimit)
      : state.history.slice(0, displayLimit);

  for (const marathonName of visibleHistory) {
    const [season, year] = marathonName.split(' ');
    const emoji = seasonEmojis[season] || '';
    const labelText = formatSeasonLabel(season, year, cardLanguage, cardJaNumberStyle);

    canvasCtx.shadowColor = 'rgba(0, 0, 0, 0.95)';
    canvasCtx.shadowBlur = 3;
    canvasCtx.shadowOffsetY = 1;
    canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontHistoryLabel, cardLanguage);
    canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    canvasCtx.fillText(labelText, CANVAS_LAYOUT.rightX, yPosition);

    const textWidth = canvasCtx.measureText(labelText).width;
    canvasCtx.textAlign = 'left';
    canvasCtx.fillText(emoji, CANVAS_LAYOUT.rightX - textWidth - 18, yPosition);
    canvasCtx.textAlign = 'right';

    const metricLine = buildHistoryMetricLine(marathonName, ctx);
    if (metricLine) {
      canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontHistorySubline, cardLanguage);
      canvasCtx.lineJoin = 'round';
      canvasCtx.lineWidth = 2;
      canvasCtx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      canvasCtx.strokeText(metricLine, CANVAS_LAYOUT.rightX, yPosition + 11);
      canvasCtx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      canvasCtx.fillText(metricLine, CANVAS_LAYOUT.rightX, yPosition + 11);
    }

    yPosition += lineHeight;
  }

  if (isTruncated) {
    canvasCtx.font = withJapaneseFonts(CANVAS_LAYOUT.fontHistoryLabel, cardLanguage);
    canvasCtx.fillStyle = accentColor;
    canvasCtx.fillText(cardCopy[cardLanguage].sidebarMore, CANVAS_LAYOUT.rightX, yPosition);
  }
}

export function drawSummaryCard(
  summaryCanvas: HTMLCanvasElement,
  bgImage: CanvasImageSource | null,
  ctx: SummaryDrawContext,
  badgeImages: Array<CanvasImageSource | null> = [],
) {
  if (!ctx.state.name) return;

  const canvasCtx = summaryCanvas.getContext('2d');
  if (!canvasCtx) return;

  canvasCtx.shadowColor = 'transparent';
  canvasCtx.shadowBlur = 0;
  canvasCtx.shadowOffsetX = 0;
  canvasCtx.shadowOffsetY = 0;
  canvasCtx.fillStyle = '#232323';
  canvasCtx.fillRect(0, 0, summaryCanvas.width, summaryCanvas.height);

  canvasCtx.save();
  canvasCtx.scale(2, 2);

  drawBackgroundImage(canvasCtx, bgImage);
  drawCardChrome(canvasCtx, ctx.accentColor);
  const titleWidth = drawHeaderSection(canvasCtx, ctx);
  drawCenterTime(canvasCtx, ctx);
  drawStatsRow(canvasCtx, ctx);
  drawHistorySidebar(canvasCtx, ctx);
  drawEmojiBadge(canvasCtx, ctx, badgeImages, titleWidth);

  canvasCtx.restore();
}
