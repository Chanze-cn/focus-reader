const CJK_CHARACTERS = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
const LATIN_AND_NUMBER_WORDS = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;
const CODE_BLOCK_WORD_WEIGHT = 0.35;
const MAX_CODE_BLOCK_WORDS = 120;

export interface WordCountResult {
  cjkCharCount: number;
  latinWordCount: number;
  rawTotalWords: number;
  weightedTotalWords: number;
}

export function countMixedWords(
  text: string,
  options?: { isCodeBlock?: boolean },
): WordCountResult {
  let cjkCharCount = 0;
  const nonCjkText = text.replace(CJK_CHARACTERS, () => {
    cjkCharCount += 1;
    return ' ';
  });
  const latinWordCount = nonCjkText.match(LATIN_AND_NUMBER_WORDS)?.length ?? 0;
  const rawTotalWords = cjkCharCount + latinWordCount;

  return {
    cjkCharCount,
    latinWordCount,
    rawTotalWords,
    weightedTotalWords: options?.isCodeBlock
      ? Math.min(Math.round(rawTotalWords * CODE_BLOCK_WORD_WEIGHT), MAX_CODE_BLOCK_WORDS)
      : rawTotalWords,
  };
}

export function estimateReadingDurationMs(totalWords: number, baselineWpm: number): number {
  if (!Number.isFinite(totalWords) || totalWords <= 0) return 0;
  if (!Number.isFinite(baselineWpm) || baselineWpm <= 0) return 0;
  return (totalWords / baselineWpm) * 60_000;
}
