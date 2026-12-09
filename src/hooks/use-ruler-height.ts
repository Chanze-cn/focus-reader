import { useEffect, useRef, useState } from 'react';
import { sendToBackground } from '@/messaging/bus';

const SAVE_DELAY_MS = 300;

interface RulerHeight {
  heightPx: number;
  onHeightChange: (heightPx: number) => void;
  error: string;
}

export function useRulerHeight(savedHeightPx: number): RulerHeight {
  const [draft, setDraft] = useState<{ heightPx: number; confirmed: boolean }>();
  const [error, setError] = useState('');
  const timer = useRef<number | undefined>(undefined);
  const revision = useRef(0);
  const saves = useRef(Promise.resolve());

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      revision.current += 1;
    },
    [],
  );

  // An earlier save may update storage while the user is still editing.
  if (draft?.confirmed && draft.heightPx === savedHeightPx) setDraft(undefined);

  function onHeightChange(heightPx: number): void {
    setDraft({ heightPx, confirmed: false });
    setError('');
    window.clearTimeout(timer.current);
    const current = ++revision.current;
    timer.current = window.setTimeout(() => {
      saves.current = saves.current.then(async () => {
        if (revision.current !== current) return;
        const result = await sendToBackground({
          type: 'UPDATE_HUD_SETTINGS',
          payload: { rulerHeightPx: heightPx },
        });
        if (revision.current !== current) return;
        if (result.ok) setDraft({ heightPx, confirmed: true });
        else setError('暂时无法保存高亮尺高度，请重试。');
      });
    }, SAVE_DELAY_MS);
  }

  return { heightPx: draft?.heightPx ?? savedHeightPx, onHeightChange, error };
}
