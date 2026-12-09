import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { isNativeControlShortcut, isReadingShortcut } from './reading-shortcuts';

const MIN_RULER_HEIGHT_PX = 24;
const MAX_RULER_HEIGHT_PX = 96;

interface ReadingRulerProps {
  heightPx: number;
  dimOpacity: number;
}

export function ReadingRuler({ heightPx, dimOpacity }: ReadingRulerProps): ReactElement {
  const layer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };
    let center = window.innerHeight / 2;
    let frame: number | undefined;

    function paint(): void {
      frame = undefined;
      const maxTop = Math.max(window.innerHeight - heightPx, 0);
      const top = Math.min(maxTop, Math.max(center - heightPx / 2, 0));
      element?.style.setProperty('--fr-ruler-top', top + 'px');
      center = top + Math.min(window.innerHeight, heightPx) / 2;
    }

    function queuePaint(): void {
      frame ??= window.requestAnimationFrame(paint);
    }

    window.addEventListener(
      'mousemove',
      (event) => {
        center = event.clientY;
        queuePaint();
      },
      options,
    );
    window.addEventListener('resize', queuePaint, options);
    window.addEventListener(
      'keydown',
      (event) => {
        if (
          (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') ||
          event.altKey ||
          event.ctrlKey ||
          event.metaKey ||
          event.shiftKey ||
          !isReadingShortcut(event) ||
          isNativeControlShortcut(event)
        )
          return;

        center += event.key === 'ArrowUp' ? -8 : 8;
        queuePaint();
      },
      options,
    );
    paint();

    return () => {
      listeners.abort();
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [heightPx]);

  return (
    <div
      ref={layer}
      className="fr-reading-ruler"
      aria-hidden="true"
      style={
        {
          '--fr-ruler-height': heightPx + 'px',
          '--fr-ruler-dim': dimOpacity,
        } as CSSProperties
      }
    />
  );
}

export function RulerHeightControl({
  heightPx,
  onHeightChange,
}: {
  heightPx: number;
  onHeightChange: (heightPx: number) => void;
}): ReactElement {
  return (
    <label className="fr-ruler-settings">
      <span>高亮尺高度</span>
      <input
        type="range"
        min={MIN_RULER_HEIGHT_PX}
        max={MAX_RULER_HEIGHT_PX}
        value={heightPx}
        onChange={(event) => onHeightChange(event.currentTarget.valueAsNumber)}
      />
      <span aria-hidden="true">{heightPx}px</span>
    </label>
  );
}
