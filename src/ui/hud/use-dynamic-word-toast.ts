import { useEffect, useRef, useState } from 'react';
import type { ContentMode } from '@/types/domain';

const TOAST_MIN_DELTA_WORDS = 50;
const TOAST_DURATION_MS = 3_000;

export function useDynamicWordToast(totalWords: number, contentMode: ContentMode): number | null {
  const [delta, setDelta] = useState<number | null>(null);
  const prevWordsRef = useRef(totalWords);
  const accumulatedRef = useRef(0);
  const visibleRef = useRef(false);
  const timerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    const diff = totalWords - prevWordsRef.current;
    prevWordsRef.current = totalWords;
    if (diff <= 0) return;

    accumulatedRef.current += diff;
    if (
      contentMode === 'DYNAMIC' &&
      (visibleRef.current || accumulatedRef.current >= TOAST_MIN_DELTA_WORDS)
    ) {
      visibleRef.current = true;
      setDelta(accumulatedRef.current);
      window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        visibleRef.current = false;
        accumulatedRef.current = 0;
        timerRef.current = undefined;
        setDelta(null);
      }, TOAST_DURATION_MS);
    }
  }, [totalWords, contentMode]);

  useEffect(
    () => () => {
      window.clearTimeout(timerRef.current);
    },
    [],
  );

  return delta;
}
