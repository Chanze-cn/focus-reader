interface ParagraphLayout {
  lineCount: number;
  topInset: number;
  bottomInset: number;
}

export function measurePacerParagraph(element: HTMLElement): ParagraphLayout {
  const style = window.getComputedStyle(element);
  const topInset = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.borderTopWidth) || 0);
  const bottomInset =
    (parseFloat(style.paddingBottom) || 0) + (parseFloat(style.borderBottomWidth) || 0);
  const lineHeight = parseFloat(style.lineHeight) || (parseFloat(style.fontSize) || 16) * 1.2;
  const height = element.offsetHeight || element.getBoundingClientRect().height;
  return {
    topInset,
    bottomInset,
    lineCount: Math.max(1, Math.round((height - topInset - bottomInset) / lineHeight)),
  };
}
