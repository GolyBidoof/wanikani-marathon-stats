import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { marathonNameToGifFilename } from '../../src/utils/parseMarathonTable.ts';
import { seasonAccentColors, DEFAULT_ACCENT_COLOR } from '../../src/theme/colors.ts';
import {
  PATHS,
  PUBLIC_DIR,
  ROOT,
  readJson,
  syncGifList,
  validateMarathonName,
  writeJson,
} from './marathonData.ts';

const PREVIEW_DIR = join(PUBLIC_DIR, 'card-previews');
const OUTPUT_JSON = join(ROOT, 'data', 'card-previews.json');
const PREVIEW_WIDTH = 320;

export type CardPreviewEntry = {
  preview: string;
  accent: string;
  extracted: string;
};

function seasonFromGif(filename: string): string {
  const match = filename.toLowerCase().match(/^(spring|summer|winter|fall|autumn)/);
  return match?.[1] ?? '';
}

function seasonFallback(filename: string): string {
  return seasonAccentColors[seasonFromGif(filename)] ?? DEFAULT_ACCENT_COLOR;
}

function hexFromRgb(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((channel) => Math.round(channel).toString(16).padStart(2, '0'))
    .join('')}`;
}

function rgbFromHex(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '');
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16),
  ];
}

function mixHex(left: string, right: string, leftWeight: number): string {
  const [lr, lg, lb] = rgbFromHex(left);
  const [rr, rg, rb] = rgbFromHex(right);
  const w = Math.min(1, Math.max(0, leftWeight));
  return hexFromRgb(lr * w + rr * (1 - w), lg * w + rg * (1 - w), lb * w + rb * (1 - w));
}

function accentScore(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2 / 255;
  const saturation = max === 0 ? 0 : (max - min) / max;
  if (lightness < 0.18 || lightness > 0.82 || saturation < 0.18) return -1;
  return saturation * 2 + (1 - Math.abs(lightness - 0.5)) + max / 255;
}

function extractAccentFromRaw(
  data: Buffer,
  width: number,
  height: number,
  channels: number,
): { hex: string; score: number } | null {
  const candidates: Array<{ score: number; r: number; g: number; b: number }> = [];
  const step = Math.max(1, Math.floor((width * height) / 1200));

  for (let i = 0; i < width * height; i += step) {
    const offset = i * channels;
    const r = data[offset] ?? 0;
    const g = data[offset + 1] ?? 0;
    const b = data[offset + 2] ?? 0;
    const score = accentScore(r, g, b);
    if (score > 0) candidates.push({ score, r, g, b });
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  const topCount = Math.max(1, Math.ceil(candidates.length * 0.12));
  const top = candidates.slice(0, topCount);
  const r = top.reduce((sum, pixel) => sum + pixel.r, 0) / top.length;
  const g = top.reduce((sum, pixel) => sum + pixel.g, 0) / top.length;
  const b = top.reduce((sum, pixel) => sum + pixel.b, 0) / top.length;
  const score = top.reduce((sum, pixel) => sum + pixel.score, 0) / top.length;

  return { hex: hexFromRgb(r, g, b), score };
}

async function processGif(filename: string): Promise<CardPreviewEntry> {
  const gifPath = join(PUBLIC_DIR, filename);
  const base = filename.replace(/\.gif$/i, '');
  const previewFilename = `${base}.webp`;
  const previewPath = join(PREVIEW_DIR, previewFilename);
  const fallback = seasonFallback(filename);

  const image = sharp(gifPath, { animated: false, pages: 1 });
  const previewBuffer = await image
    .rotate()
    .resize({ width: PREVIEW_WIDTH, withoutEnlargement: true })
    .webp({ quality: 62 })
    .toBuffer();

  await sharp(previewBuffer).toFile(previewPath);

  const sample = await sharp(previewBuffer)
    .resize(48, 48, { fit: 'cover' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const sampled = extractAccentFromRaw(
    sample.data,
    sample.info.width,
    sample.info.height,
    sample.info.channels,
  ) ?? { hex: fallback, score: 0 };

  const extractedWeight = Math.min(0.7, Math.max(0.25, sampled.score / 3.2));
  const accent = mixHex(sampled.hex, fallback, extractedWeight);

  return {
    preview: `card-previews/${previewFilename}`,
    accent,
    extracted: sampled.hex,
  };
}

export async function generateCardPreviews(gifFilenames?: string[]) {
  if (!existsSync(PREVIEW_DIR)) mkdirSync(PREVIEW_DIR, { recursive: true });

  const availableGifs = readdirSync(PUBLIC_DIR)
    .filter((name) => name.toLowerCase().endsWith('.gif'))
    .sort();
  const targets = gifFilenames ?? availableGifs;

  if (targets.length === 0) {
    throw new Error(`No GIFs found in ${PUBLIC_DIR}`);
  }
  for (const filename of targets) {
    if (!availableGifs.includes(filename)) {
      throw new Error(`GIF not found in ${PUBLIC_DIR}: ${filename}`);
    }
  }

  const existingCatalog =
    gifFilenames && existsSync(OUTPUT_JSON)
      ? (readJson(OUTPUT_JSON) as Record<string, CardPreviewEntry>)
      : {};
  const catalog: Record<string, CardPreviewEntry> = { ...existingCatalog };
  const generated: Record<string, CardPreviewEntry> = {};

  for (const filename of targets) {
    process.stdout.write(`Generating preview for ${filename}… `);
    const entry = await processGif(filename);
    catalog[filename] = entry;
    generated[filename] = entry;
    console.log(`${entry.accent} → ${entry.preview}`);
  }

  const sortedCatalog = Object.fromEntries(
    Object.keys(catalog)
      .sort()
      .map((filename) => [filename, catalog[filename]]),
  );
  writeJson(OUTPUT_JSON, sortedCatalog);
  console.log(`Wrote ${OUTPUT_JSON} (${Object.keys(sortedCatalog).length} entries)`);
  return generated;
}

export async function addMarathonGif(marathonName: string, sourcePath: string) {
  validateMarathonName(marathonName);
  if (!sourcePath.toLowerCase().endsWith('.gif')) {
    throw new Error(`Expected a .gif file, received: ${sourcePath}`);
  }
  if (!existsSync(sourcePath)) {
    throw new Error(`GIF file not found: ${sourcePath}`);
  }

  const filename = marathonNameToGifFilename(marathonName);
  const destination = join(PUBLIC_DIR, filename);
  if (resolve(sourcePath) !== resolve(destination)) {
    copyFileSync(sourcePath, destination);
  }

  const allStats = readJson(PATHS.allStats) as Record<string, unknown>;
  const { gifs } = syncGifList(allStats);
  writeJson(PATHS.gifs, gifs);
  const generated = await generateCardPreviews([filename]);

  return {
    filename,
    destination,
    preview: generated[filename],
  };
}
