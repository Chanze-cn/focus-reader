import { useEffect } from 'react';
import type { UserSettings } from '@/types/storage';

type TypographySettings = Pick<UserSettings, 'cleanLineHeight' | 'cleanLetterSpacingEm'>;

const ATTRIBUTE = 'data-fr-clean-typography';
const ACTIVE = 'active';
const SCOPE = '[data-fr-clean-typography="active"]';
const BLOCKS =
  ':where(p, li, blockquote, :is(div, section):not(:has(div, section, p, li, blockquote, h1, h2, h3, h4, pre)))';
const EXCLUDED_SUBTREES =
  ':where(nav, header, footer, aside, form, [role="navigation"], [role="complementary"], [contenteditable], pre, table, [id*="comment" i], [class*="comment" i])';

export function applyCleanTypography(
  root: HTMLElement,
  {
    cleanLineHeight,
    cleanLetterSpacingEm,
  }: Pick<UserSettings, 'cleanLineHeight' | 'cleanLetterSpacingEm'>,
): () => void {
  const document = root.ownerDocument;
  const original = root.getAttribute(ATTRIBUTE);
  const style = document.createElement('style');
  style.id = 'fr-clean-typography-style';
  style.textContent = `
    @media screen {
      ${SCOPE}${BLOCKS}:not(${EXCLUDED_SUBTREES}, ${EXCLUDED_SUBTREES} *),
      ${SCOPE} ${BLOCKS}:not(${EXCLUDED_SUBTREES}, ${EXCLUDED_SUBTREES} *) {
        line-height: ${cleanLineHeight} !important;
        letter-spacing: ${cleanLetterSpacingEm}em !important;
        margin-block-end: 1.2em !important;
        max-inline-size: min(70ch, 760px) !important;
        text-align: left !important;
      }
    }
  `;
  root.setAttribute(ATTRIBUTE, ACTIVE);
  (document.head ?? document.documentElement).append(style);

  return () => {
    style.remove();
    if (root.getAttribute(ATTRIBUTE) !== ACTIVE) return;
    if (original === null) root.removeAttribute(ATTRIBUTE);
    else root.setAttribute(ATTRIBUTE, original);
  };
}

export function useCleanTypography(
  root: HTMLElement | null,
  enabled: boolean,
  { cleanLineHeight, cleanLetterSpacingEm }: TypographySettings,
): void {
  useEffect(() => {
    if (enabled && root)
      return applyCleanTypography(root, { cleanLineHeight, cleanLetterSpacingEm });
  }, [root, enabled, cleanLineHeight, cleanLetterSpacingEm]);
}
