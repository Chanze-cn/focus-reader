import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { SessionController } from '@/core/tracker/session-controller';
import type { InPageControls } from '@/messaging/inpage-controls';
import { mountPacerPlayback, type PacerMode, type PacerOptions } from '@/ui/assist/pacer-playback';
import { isNativeControlShortcut, isReadingShortcut } from '@/ui/assist/reading-shortcuts';

export type PacerSession = Pick<SessionController, 'article' | 'baselineWpm' | 'setPacerPlayback'>;

interface UsePacerPlaybackOptions extends PacerOptions {
  controller: PacerSession;
  controls: InPageControls;
  enabled: boolean;
}

interface PacerPlaybackState {
  overlay: RefObject<HTMLDivElement | null>;
  mode: PacerMode;
  togglePause: () => void;
  restart: () => void;
}

export function usePacerPlayback({
  controller,
  controls,
  enabled,
  targetWpm,
  autoScroll,
  suspended,
}: UsePacerPlaybackOptions): PacerPlaybackState {
  const overlay = useRef<HTMLDivElement>(null);
  const player = useRef<ReturnType<typeof mountPacerPlayback> | null>(null);
  const [mode, setMode] = useState<PacerMode>('finished');
  const togglePause = useCallback(() => player.current?.togglePause(), []);
  const restart = useCallback(() => player.current?.restart(), []);

  useEffect(() => {
    if (!enabled || !overlay.current) return;
    const mounted = mountPacerPlayback(overlay.current, controller.article, setMode, (target) =>
      controller.setPacerPlayback(target),
    );
    player.current = mounted;
    return () => {
      mounted.dispose();
      player.current = null;
    };
  }, [controller, enabled]);

  const { paragraphs, rootElement } = controller.article;

  useEffect(() => {
    player.current?.configure({ targetWpm, autoScroll, suspended });
  }, [controller, enabled, targetWpm, autoScroll, suspended]);

  useEffect(() => {
    player.current?.syncArticle({ rootElement, paragraphs });
  }, [rootElement, paragraphs]);

  useEffect(() => {
    if (suspended) return;
    function onKeyDown(event: KeyboardEvent): void {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      const altP = event.altKey && event.code === 'KeyP';
      const space = !event.altKey && event.code === 'Space' && enabled;
      if ((!altP && !space) || !isReadingShortcut(event) || isNativeControlShortcut(event)) return;

      event.preventDefault();
      if (event.repeat) return;
      if (altP) {
        controls.updateAssist({ pacerEnabled: !controls.getSnapshot().assist.pacerEnabled });
      } else {
        togglePause();
      }
    }

    window.addEventListener('keydown', onKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [controls, enabled, suspended, togglePause]);

  return { overlay, mode, togglePause, restart };
}
