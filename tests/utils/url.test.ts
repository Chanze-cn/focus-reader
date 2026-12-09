import { describe, expect, it } from 'vitest';
import { normalizeArticleUrl } from '@/utils/url';
import { toDateKey } from '@/utils/date';

describe('normalizeArticleUrl', () => {
  it('should remove tracking and fragment while preserving article parameters and repeated values', () => {
    const url =
      'https://Example.com:443/read?chapter=2&utm_source=share&UTM_CUSTOM=x&spm=1&from=feed&fbclid=1&gclid=1&chapter=3#p2';
    const normalized = 'https://example.com/read?chapter=2&chapter=3';
    expect(normalizeArticleUrl(url)).toBe(normalized);
    expect(normalizeArticleUrl(normalized)).toBe(normalized);
  });

  it('should preserve unsupported and invalid URLs', () => {
    expect(normalizeArticleUrl('file:///read#p2')).toBe('file:///read#p2');
    expect(normalizeArticleUrl('/read?chapter=2')).toBe('/read?chapter=2');
  });
});

describe('toDateKey', () => {
  it('should use the local calendar date for both dates and timestamps', () => {
    const local = new Date(2026, 0, 3, 0, 15);
    expect(toDateKey(local)).toBe('2026-01-03');
    expect(toDateKey(local.getTime())).toBe('2026-01-03');
  });
});
