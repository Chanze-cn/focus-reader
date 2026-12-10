const TEXT_INPUT =
  'input, textarea, select, [role="textbox"], [contenteditable]:not([contenteditable="false"])';
const NATIVE_CONTROL = 'button, a[href], summary, [role="button"]';

export function isEditableTarget(target: EventTarget): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches(TEXT_INPUT));
}

export function isReadingShortcut(event: KeyboardEvent): boolean {
  const active = document.activeElement;
  const deepActive = active?.shadowRoot?.activeElement ?? active;
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    document.designMode !== 'on' &&
    !(deepActive && isEditableTarget(deepActive)) &&
    !event.composedPath().some(isEditableTarget)
  );
}

export function isNativeControlShortcut(event: KeyboardEvent): boolean {
  return event
    .composedPath()
    .some((target) => target instanceof Element && target.matches(NATIVE_CONTROL));
}
