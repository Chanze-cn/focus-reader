import { describe, expect, it } from 'vitest';
import { formatDuration, formatEstimatedDuration, formatWordCount } from '@/utils/format';

describe('reading display formatting', () => {
  it.each([
    [0, '0s'],
    [999, '0s'],
    [59_999, '59s'],
    [60_000, '1m'],
    [252_000, '4m 12s'],
    [3_660_000, '1h 1m'],
    [-1, '0s'],
    [Number.NaN, '0s'],
    [Infinity, '0s'],
  ])('should format %s milliseconds as %s', (duration, expected) => {
    expect(formatDuration(duration)).toBe(expected);
  });

  it('should format minute estimates and group word counts', () => {
    expect(formatEstimatedDuration(210_000)).toBe('约 3.5 分钟');
    expect(formatEstimatedDuration(30_000)).toBe('约 0.5 分钟');
    expect(formatEstimatedDuration(-1)).toBe('约 0 分钟');
    expect(formatWordCount(2_480)).toBe('2,480');
    expect(formatWordCount(Infinity)).toBe('0');
  });
});
