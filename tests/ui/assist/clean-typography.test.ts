// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { applyCleanTypography } from '@/ui/assist/clean-typography';

const settings = { cleanLineHeight: 1.8, cleanLetterSpacingEm: 0.025 };

afterEach(() => {
  document.body.replaceChildren();
  document.head.replaceChildren();
});

describe('reversible typography', () => {
  it('should scope one stylesheet to the identified article and remove it completely', () => {
    document.body.innerHTML = '<nav>导航</nav><article><p>正文</p></article>';
    const root = document.querySelector('article')!;
    const before = document.body.innerHTML;
    const restore = applyCleanTypography(root, settings);

    expect(root.getAttribute('data-fr-clean-typography')).toBe('active');
    expect(document.querySelectorAll('[data-fr-clean-typography]')).toHaveLength(1);
    const stylesheet = document.getElementById('fr-clean-typography-style');
    expect(stylesheet?.parentElement).toBe(document.head);
    expect(stylesheet?.textContent).toContain('[data-fr-clean-typography="active"]');
    expect(stylesheet?.textContent).toContain('line-height: 1.8 !important');
    expect(stylesheet?.textContent).toContain('letter-spacing: 0.025em !important');
    expect(stylesheet?.textContent).toContain('text-align: left !important');
    restore();

    expect(document.body.innerHTML).toBe(before);
    expect(document.getElementById('fr-clean-typography-style')).toBeNull();
  });

  it('should preserve an original marker and later host mutations', () => {
    document.body.innerHTML = '<article data-fr-clean-typography="host"></article>';
    const root = document.querySelector('article')!;
    const restore = applyCleanTypography(root, settings);
    root.remove();
    restore();
    expect(root.getAttribute('data-fr-clean-typography')).toBe('host');

    const restoreAgain = applyCleanTypography(root, settings);
    root.setAttribute('data-fr-clean-typography', 'changed-by-host');
    restoreAgain();
    expect(root.getAttribute('data-fr-clean-typography')).toBe('changed-by-host');
    expect(document.getElementById('fr-clean-typography-style')).toBeNull();
  });
});
