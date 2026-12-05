/** Caret helpers for the plain-text block elements. Offsets are in characters of the block's text. */

export function getCaretOffset(el: HTMLElement): number | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.selectNodeContents(el);
  range.setEnd(sel.anchorNode as Node, sel.anchorOffset);
  return range.toString().length;
}

export function isSelectionCollapsed(): boolean {
  const sel = window.getSelection();
  return !sel || sel.isCollapsed;
}

export function setCaretOffset(el: HTMLElement, offset: number) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  let remaining = Math.max(0, offset);
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const len = node.textContent?.length ?? 0;
    if (remaining <= len) {
      range.setStart(node, remaining);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
      return;
    }
    remaining -= len;
    node = walker.nextNode();
  }
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

/** Is the caret on the first (or last) visual line of the block? Used to move between blocks with the arrow keys. */
export function caretOnEdgeLine(el: HTMLElement, edge: "first" | "last"): boolean {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0).cloneRange();
  range.collapse(true);
  const rects = range.getClientRects();
  const caret = rects.length ? rects[0] : (range.startContainer as HTMLElement).getBoundingClientRect?.();
  if (!caret || (caret.height === 0 && caret.top === 0)) return (getCaretOffset(el) ?? 0) === (edge === "first" ? 0 : el.textContent?.length ?? 0);
  const box = el.getBoundingClientRect();
  const line = caret.height || 16;
  return edge === "first" ? caret.top - box.top < line * 0.9 : box.bottom - caret.bottom < line * 0.9;
}
