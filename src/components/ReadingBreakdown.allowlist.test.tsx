import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ReadingBreakdown from './ReadingBreakdown';

vi.mock('../hooks/useReadingBreakdownChart', () => ({
  useReadingBreakdownChart: () => ({
    containerRef: { current: null },
    canvasRef: { current: null },
  }),
}));

describe('ReadingBreakdown allowlist', () => {
  afterEach(() => {
    cleanup();
  });

  it('hides the user reading breakdown when the person ID is not allowlisted', () => {
    const { container } = render(<ReadingBreakdown username="pocketcat" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders the user reading breakdown when the person ID is allowlisted', () => {
    render(<ReadingBreakdown username="GolyBidoof" />);
    expect(screen.getByRole('heading', { name: 'Reading breakdown' })).toBeInTheDocument();
  });
});
