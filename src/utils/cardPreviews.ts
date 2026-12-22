import cardPreviews from '../../data/card-previews.json';
import { seasonAccentColors } from '../theme/colors';
import { marathonNameToGif } from './marathonTheme';

export interface CardPreviewMeta {
  preview: string;
  accent: string;
  extracted: string;
}

const catalog = cardPreviews as Record<string, CardPreviewMeta>;

export function getCardPreviewMeta(marathonName: string): CardPreviewMeta | null {
  const gif = marathonNameToGif(marathonName);
  return catalog[gif] ?? null;
}

export function getMarathonAccentColor(marathonName: string, fallbackAccent?: string): string {
  const season = marathonName.split(' ')[0]?.toLowerCase() ?? '';
  return seasonAccentColors[season] ?? fallbackAccent ?? seasonAccentColors.spring;
}

export function getMarathonPreviewUrl(marathonName: string): string | null {
  const meta = getCardPreviewMeta(marathonName);
  if (!meta?.preview) return null;
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${meta.preview.replace(/^\//, '')}`;
}
