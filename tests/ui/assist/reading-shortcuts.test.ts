// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { isReadingShortcut } from '@/ui/assist/reading-shortcuts';

function permitsKeyboardShortcut(target: EventTarget): boolean | undefined {
  let permitted: boolean | undefined;
  window.addEventListener(
    'keydown',
    (event) => {
      permitted = isReadingShortcut(event);
    },
    { once: true, passive: true },
  );
  target.dispatchEvent(
    new KeyboardEvent('keydown', { bubbles: true, composed: true, code: 'Space' }),
  );
  return permitted;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('reading shortcuts', () => {
  it('should allow the document surface and ignore typing controls including nested shadow editors', () => {
    document.body.innerHTML =
      '<div contenteditable><span>输入</span></div><textarea></textarea><select></select>';
    const host = document.createElement('div');
    document.body.append(host);
    const editor = document.createElement('input');
    host.attachShadow({ mode: 'open' }).append(editor);

    expect(permitsKeyboardShortcut(document.body)).toBe(true);
    for (const target of [
      document.querySelector('span')!,
      document.querySelector('textarea')!,
      document.querySelector('select')!,
      editor,
    ]) {
      expect(permitsKeyboardShortcut(target)).toBe(false);
    }
  });
});
