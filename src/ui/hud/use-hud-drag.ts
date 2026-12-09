import { useRef, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import type { HudPosition } from '@/types/storage';

interface HudDrag {
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: () => void;
  onClick: (event: MouseEvent<HTMLButtonElement>) => void;
}

function nearestDock(x: number, y: number): HudPosition {
  const right = window.innerWidth - x;
  const bottom = window.innerHeight - y;
  const topRight = Math.hypot(right, y);
  const bottomLeft = Math.hypot(x, bottom);
  const bottomRight = Math.hypot(right, bottom);
  if (topRight < bottomRight && topRight < bottomLeft) return 'top-right';
  return bottomLeft < bottomRight ? 'bottom-left' : 'bottom-right';
}

export function useHudDrag(
  corner: RefObject<HTMLDivElement | null>,
  onDockChange: (position: HudPosition) => void,
  onActivate: () => void,
): HudDrag {
  const pointer = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  function clearDrag(): void {
    pointer.current = null;
    corner.current?.style.removeProperty('translate');
  }

  return {
    onPointerDown(event) {
      if (event.button !== 0 || !event.isPrimary) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
      suppressClick.current = false;
    },
    onPointerMove(event) {
      const start = pointer.current;
      if (!start || start.id !== event.pointerId) return;
      const x = event.clientX - start.x;
      const y = event.clientY - start.y;
      if (Math.hypot(x, y) > 8) start.moved = true;
      if (start.moved && corner.current) corner.current.style.translate = `${x}px ${y}px`;
    },
    onPointerUp(event) {
      const start = pointer.current;
      if (!start || start.id !== event.pointerId) return;
      clearDrag();
      suppressClick.current = start.moved;
      if (start.moved) onDockChange(nearestDock(event.clientX, event.clientY));
    },
    onPointerCancel: clearDrag,
    onClick(event) {
      if (!suppressClick.current || event.detail === 0) onActivate();
      suppressClick.current = false;
    },
  };
}
