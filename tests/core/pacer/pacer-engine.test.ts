// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest';
import {
  buildPacerSchedule,
  calculateRecommendedPacerWpm,
  PacerProgress,
} from '@/core/pacer/pacer-engine';
import type { ParagraphMeta } from '@/types/domain';

function paragraph(wordCount: number, text = '示例。', index = 0): ParagraphMeta {
  const element = document.createElement('p');
  element.textContent = text;
  return { index, element, wordCount, expectedReadMs: 0, isCodeBlock: false, previewText: '' };
}

describe('Pacer schedule', () => {
  it('should recommend 8% above baseline by default and clamp adjustments to 80–800', () => {
    expect(calculateRecommendedPacerWpm(220)).toBe(238);
    expect(calculateRecommendedPacerWpm(300, -0.1)).toBe(270);
    expect(calculateRecommendedPacerWpm(30)).toBe(80);
    expect(calculateRecommendedPacerWpm(800)).toBe(800);
    expect(calculateRecommendedPacerWpm(NaN)).toBe(80);
  });

  it('should keep 45 words in one step and add a longer pause after terminal punctuation', () => {
    const getLineCount = vi.fn(() => 4);
    expect(
      buildPacerSchedule(
        [paragraph(45, '「结束。」', 9), paragraph(4, '无标点', 10)],
        240,
        getLineCount,
      ),
    ).toEqual([
      {
        paragraphIndex: 9,
        subLineIndex: 0,
        totalSubLines: 1,
        wordCount: 45,
        hasTerminalPunctuation: true,
        durationMs: 11_650,
      },
      {
        paragraphIndex: 10,
        subLineIndex: 0,
        totalSubLines: 1,
        wordCount: 4,
        hasTerminalPunctuation: false,
        durationMs: 1_250,
      },
    ]);
    expect(getLineCount).not.toHaveBeenCalled();
  });

  it('should partition a long paragraph without losing words and rescale durations at a different pace', () => {
    const block = paragraph(100, 'Have you finished?');
    const getLineCount = vi.fn(() => 3.9);
    const schedule = buildPacerSchedule([block], 240, getLineCount);
    const faster = buildPacerSchedule([block], 480, getLineCount);
    expect(getLineCount).toHaveBeenCalledWith(block.element);
    expect(schedule.map(({ wordCount }) => wordCount)).toEqual([33, 33, 34]);
    expect(schedule.map(({ hasTerminalPunctuation }) => hasTerminalPunctuation)).toEqual([
      false,
      false,
      true,
    ]);
    expect(schedule.map(({ durationMs }) => durationMs)).toEqual([8_250, 8_250, 8_900]);
    expect(faster.map(({ durationMs }) => durationMs)).toEqual([4_125, 4_125, 4_650]);
  });

  it('should tolerate missing measurements and skip paragraphs without readable words', () => {
    const block = paragraph(46);
    expect(buildPacerSchedule([paragraph(0), paragraph(Infinity), block], 0)).toMatchObject([
      { totalSubLines: 1, durationMs: 34_900 },
    ]);
    expect(buildPacerSchedule([block], 240, () => NaN)).toHaveLength(1);
    expect(buildPacerSchedule([block], 240, () => -5)).toHaveLength(1);
    const crowded = buildPacerSchedule([block], 240, () => 1_000);
    expect(crowded).toHaveLength(46);
    expect(crowded.every(({ wordCount }) => wordCount === 1)).toBe(true);
  });

  it('should carry step progress through a pause, speed change, and layout reflow', () => {
    const block = paragraph(80);
    const progress = new PacerProgress();
    expect(progress.step).toBeUndefined();
    expect(progress.remainingMs).toBe(0);
    progress.spend(500);
    progress.reflow([]);

    progress.start(
      buildPacerSchedule([block], 240, () => 2),
      -0.1,
    );
    progress.spend(5_000);
    expect(progress.remainingMs).toBe(5_000);
    progress.reflow(buildPacerSchedule([block], 480, () => 2));
    expect(progress.remainingMs).toBe(2_500);
    progress.reflow(buildPacerSchedule([block], 480, () => 4));
    expect(progress.step?.subLineIndex).toBe(1);
    expect(progress.remainingMs).toBe(2_500);
    expect(progress.next()).toBe(true);
    expect(progress.step?.subLineIndex).toBe(2);

    progress.start(
      buildPacerSchedule([block], 240, () => 4),
      2,
    );
    expect(progress.step?.subLineIndex).toBe(3);
    progress.spend(9_000);
    expect(progress.remainingMs).toBe(0);
    expect(progress.next()).toBe(false);
  });
});
