export const ACCENT_PALETTE = {
  pink: '#ff00aa',
  blue: '#00aaff',
  purple: '#a100ff',
  orange: '#ff5f00',
  green: '#00d47e',
  yellow: '#ffb800',
} as const;

export type AccentColorName = keyof typeof ACCENT_PALETTE;

export interface AccentColorOption {
  name: AccentColorName;
  color: string;
  labelKey: string;
}

export const ACCENT_COLOR_OPTIONS: AccentColorOption[] = [
  { name: 'pink', color: ACCENT_PALETTE.pink, labelKey: 'appearance.colors.pink' },
  { name: 'blue', color: ACCENT_PALETTE.blue, labelKey: 'appearance.colors.blue' },
  { name: 'purple', color: ACCENT_PALETTE.purple, labelKey: 'appearance.colors.purple' },
  { name: 'orange', color: ACCENT_PALETTE.orange, labelKey: 'appearance.colors.orange' },
  { name: 'green', color: ACCENT_PALETTE.green, labelKey: 'appearance.colors.green' },
  { name: 'yellow', color: ACCENT_PALETTE.yellow, labelKey: 'appearance.colors.yellow' },
];

export const accentColors: string[] = ACCENT_COLOR_OPTIONS.map((option) => option.color);

export const DEFAULT_ACCENT_COLOR = ACCENT_PALETTE.pink;

export const ACCENT_COLOR_LABEL_KEYS: Record<string, string> = Object.fromEntries(
  ACCENT_COLOR_OPTIONS.map((option) => [option.color.toLowerCase(), option.labelKey]),
);

export const seasonAccentColors: Record<string, string> = {
  spring: ACCENT_PALETTE.pink,
  winter: ACCENT_PALETTE.blue,
  fall: ACCENT_PALETTE.orange,
  autumn: ACCENT_PALETTE.orange,
  summer: ACCENT_PALETTE.yellow,
};

export const COLORS = {
  bg: '#1a1a1a',
  surface: '#232323',
  surfaceRaised: '#2a2a2a',
  surfaceControl: '#333333',
  surfaceControlHover: '#444444',
  border: '#333333',
  borderStrong: '#444444',
  textPrimary: '#f0f0f0',
  textSecondary: '#c8c8c8',
  textMuted: '#9a9a9a',
  white: '#ffffff',
  black: '#000000',
} as const;

export const CHART_METRIC_COLORS: Record<string, string> = {
  time: '#A78BFA',
  participants: '#FF6B35',
  characters: '#F72585',
  pages: '#4CC9F0',
  sources: '#FFD166',
  volume: '#06D6A0',
};

export const CHART_METRIC_FALLBACK_COLORS: Record<string, string> = {
  time: '#C4B5FD',
  pages: '#90E0EF',
  characters: '#FF85A1',
  volume: '#80ED99',
  sources: '#FFE66D',
  participants: '#FF9E6D',
};

export const CHART_COLORS = {
  grid: withAlpha(COLORS.white, 0.06),
  axisText: COLORS.textMuted,
  axisBorder: withAlpha(COLORS.white, 0.08),
  legendText: COLORS.textSecondary,
  tooltipBackground: withAlpha(COLORS.bg, 0.94),
  tooltipTitle: COLORS.textPrimary,
  tooltipBody: COLORS.textPrimary,
  tooltipBorder: withAlpha(COLORS.white, 0.14),
  pointBorder: COLORS.bg,
} as const;

const OUTLINE_OPACITY = 0.8;

export const CARD_TEXT = {
  weights: {
    title: 700,
    label: 600,
    value: 700,
    hero: 800,
  },
  colors: {
    primary: COLORS.textPrimary,
    secondary: COLORS.textSecondary,
  },
  shadow: {
    color: COLORS.black,
    blur: 5,
    offsetX: 0,
    offsetY: 1,
  },
  outline: {
    dark: withAlpha(COLORS.black, OUTLINE_OPACITY),
    shade: 0.55,
    width: 2,
  },
} as const;

export const CARD_OVERLAY_STOPS = [
  { offset: 0, alpha: 0.28 },
  { offset: 0.55, alpha: 0.52 },
  { offset: 1, alpha: 0.7 },
] as const;

export function cardOverlayCss(): string {
  const stops = CARD_OVERLAY_STOPS.map(
    ({ offset, alpha }) => `${withAlpha(COLORS.bg, alpha)} ${offset * 100}%`,
  ).join(', ');
  return `linear-gradient(180deg, ${stops})`;
}

export function hexToRgb(hexColor: string): [number, number, number] | null {
  const hex = hexColor.replace('#', '');
  const normalized =
    hex.length === 3
      ? hex
          .split('')
          .map((char) => char + char)
          .join('')
      : hex;
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null;
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

export function withAlpha(hexColor: string, alpha: number): string {
  const rgb = hexToRgb(hexColor) ?? (hexToRgb(COLORS.textMuted) as [number, number, number]);
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

function toLinearChannel(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hexColor: string): number {
  const rgb = hexToRgb(hexColor);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map(toLinearChannel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const ACCENT_OUTLINE_SHADE_THRESHOLD = relativeLuminance(ACCENT_PALETTE.blue);

function darkenHexColor(hexColor: string, amount: number): string {
  const rgb = hexToRgb(hexColor);
  if (!rgb) return CARD_TEXT.outline.dark;
  const [r, g, b] = rgb.map((channel) => Math.round(channel * (1 - amount)));
  return `rgba(${r}, ${g}, ${b}, ${OUTLINE_OPACITY})`;
}

export function accentOutlineColor(accentColor: string): string {
  return relativeLuminance(accentColor) < ACCENT_OUTLINE_SHADE_THRESHOLD
    ? darkenHexColor(accentColor, CARD_TEXT.outline.shade)
    : CARD_TEXT.outline.dark;
}

export const ACCENT_TEXT_CONTRAST = 5;

export function contrastRatio(firstColor: string, secondColor: string): number {
  const lighter = Math.max(relativeLuminance(firstColor), relativeLuminance(secondColor));
  const darker = Math.min(relativeLuminance(firstColor), relativeLuminance(secondColor));
  return (lighter + 0.05) / (darker + 0.05);
}

function mixHexColors(firstColor: string, secondColor: string, amount: number): string {
  const first = hexToRgb(firstColor);
  const second = hexToRgb(secondColor);
  if (!first || !second) return firstColor;
  const channels = first.map((channel, index) =>
    Math.round(channel * (1 - amount) + second[index] * amount),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function accentTextColor(accentColor: string): string {
  let amount = 0;
  let color = accentColor;
  while (contrastRatio(color, COLORS.surface) < ACCENT_TEXT_CONTRAST && amount < 1) {
    amount = Math.round((amount + 0.01) * 100) / 100;
    color = mixHexColors(accentColor, COLORS.textPrimary, amount);
  }
  return color;
}

export const CSS_COLOR_TOKENS: Record<string, string> = {
  '--accent-color': DEFAULT_ACCENT_COLOR,
  '--color-accent-pink': ACCENT_PALETTE.pink,
  '--color-accent-blue': ACCENT_PALETTE.blue,
  '--bg-color': COLORS.bg,
  '--card-bg': COLORS.surface,
  '--surface-raised': COLORS.surfaceRaised,
  '--surface-control': COLORS.surfaceControl,
  '--surface-control-hover': COLORS.surfaceControlHover,
  '--border-color': COLORS.border,
  '--border-color-strong': COLORS.borderStrong,
  '--text-primary': COLORS.textPrimary,
  '--text-secondary': COLORS.textSecondary,
  '--text-muted': COLORS.textMuted,
  '--color-white': COLORS.white,
  '--color-black': COLORS.black,
  '--panel-bg': withAlpha(COLORS.white, 0.03),
  '--panel-border': withAlpha(COLORS.white, 0.07),
  '--surface-panel': withAlpha(COLORS.surface, 0.65),
  '--surface-panel-border': withAlpha(COLORS.white, 0.08),
  '--surface-panel-shadow': `0 4px 20px ${withAlpha(COLORS.black, 0.3)}`,
  '--card-overlay': cardOverlayCss(),
  '--card-text-shadow': `0 ${CARD_TEXT.shadow.offsetY}px ${CARD_TEXT.shadow.blur}px ${CARD_TEXT.shadow.color}`,
  '--card-hover-shadow': `0 6px 24px ${withAlpha(COLORS.black, 0.35)}`,
  '--card-weight-title': String(CARD_TEXT.weights.title),
  '--card-weight-label': String(CARD_TEXT.weights.label),
  '--card-weight-value': String(CARD_TEXT.weights.value),
  '--card-weight-hero': String(CARD_TEXT.weights.hero),
};

export function applyThemeTokens(root: HTMLElement = document.documentElement): void {
  for (const [name, value] of Object.entries(CSS_COLOR_TOKENS)) {
    root.style.setProperty(name, value);
  }
}
