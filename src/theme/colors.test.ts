import { describe, expect, it } from 'vitest';
import {
  ACCENT_PALETTE,
  ACCENT_TEXT_CONTRAST,
  CARD_TEXT,
  COLORS,
  accentOutlineColor,
  accentTextColor,
  contrastRatio,
  relativeLuminance,
} from './colors';

describe('accentOutlineColor', () => {
  it('uses a subtle darkened shade below the blue accent threshold', () => {
    expect(relativeLuminance(ACCENT_PALETTE.purple)).toBeLessThan(
      relativeLuminance(ACCENT_PALETTE.blue),
    );
    for (const accent of [ACCENT_PALETTE.purple, ACCENT_PALETTE.pink, ACCENT_PALETTE.orange]) {
      const outline = accentOutlineColor(accent);
      expect(outline).not.toBe(CARD_TEXT.outline.dark);
      expect(outline).not.toContain('240, 240, 240');
    }
  });

  it('keeps the dark outline for blue and brighter accents', () => {
    expect(accentOutlineColor(ACCENT_PALETTE.blue)).toBe(CARD_TEXT.outline.dark);
    expect(accentOutlineColor(ACCENT_PALETTE.green)).toBe(CARD_TEXT.outline.dark);
    expect(accentOutlineColor(ACCENT_PALETTE.yellow)).toBe(CARD_TEXT.outline.dark);
  });
});

describe('accentTextColor', () => {
  it('lightens accent text until every accent reaches the contrast target', () => {
    for (const accent of Object.values(ACCENT_PALETTE)) {
      const textColor = accentTextColor(accent);
      expect(contrastRatio(textColor, COLORS.surface)).toBeGreaterThanOrEqual(ACCENT_TEXT_CONTRAST);
    }
    expect(accentTextColor(ACCENT_PALETTE.purple)).not.toBe(ACCENT_PALETTE.purple);
    expect(accentTextColor(ACCENT_PALETTE.pink)).not.toBe(ACCENT_PALETTE.pink);
    expect(accentTextColor(ACCENT_PALETTE.blue)).toBe(ACCENT_PALETTE.blue);
  });
});
