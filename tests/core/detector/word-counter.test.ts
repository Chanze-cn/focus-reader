import { describe, expect, it } from 'vitest';
import { countMixedWords, estimateReadingDurationMs } from '@/core/detector/word-counter';

describe('countMixedWords', () => {
  it.each([
    ['清读，保持专注。', 6, 0],
    ['汉字、日本語、かな・カナ、한글、𠀀', 12, 0],
    ['Read a chapter in two minutes.', 0, 6],
    ['在React19中使用useEffect和IndexedDB存储200条数据', 10, 4],
    ["Don’t re-enter O'Reilly; 200 files: naïve v1.0", 0, 8],
    ['… —\n🙂，。!?', 0, 0],
    ['', 0, 0],
  ])('should count %j as %i CJK characters and %i other words', (text, cjk, latin) => {
    expect(countMixedWords(text)).toEqual({
      cjkCharCount: cjk,
      latinWordCount: latin,
      rawTotalWords: cjk + latin,
      weightedTotalWords: cjk + latin,
    });
  });

  it.each([
    [1, 0],
    [10, 4],
    [343, 120],
    [500, 120],
  ])('should weight and cap %i code words at %i WordUnits', (words, weighted) => {
    const text = 'value '.repeat(words);
    expect(countMixedWords(text, { isCodeBlock: true })).toEqual({
      cjkCharCount: 0,
      latinWordCount: words,
      rawTotalWords: words,
      weightedTotalWords: weighted,
    });
    expect(countMixedWords(text, { isCodeBlock: false }).weightedTotalWords).toBe(words);
  });
});

describe('estimateReadingDurationMs', () => {
  it('should use the supplied baseline and preserve fractional milliseconds', () => {
    expect(estimateReadingDurationMs(110, 220)).toBe(30_000);
    expect(estimateReadingDurationMs(1, 220)).toBeCloseTo(272.727);
  });

  it.each([
    [0, 220],
    [-1, 220],
    [Infinity, 220],
    [100, 0],
    [100, -1],
    [100, NaN],
  ])('should return zero for an invalid estimate input (%s words at %s WPM)', (words, wpm) => {
    expect(estimateReadingDurationMs(words, wpm)).toBe(0);
  });
});
