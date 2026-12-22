import { describe, expect, it } from 'vitest';
import { ACCENT_PALETTE, CARD_TEXT, accentOutlineColor, relativeLuminance } from './colors';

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
