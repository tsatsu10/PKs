import { useLayoutEffect, type RefObject } from 'react';

export type PanelAlign = 'start' | 'end';

/** Left and right edges a panel can show in: the viewport, narrowed by every ancestor that clips sideways. */
function clipEdges(el: HTMLElement): { left: number; right: number } {
  let left = 0;
  let right = document.documentElement.clientWidth || window.innerWidth;
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    if (getComputedStyle(p).overflowX === 'visible') continue;
    const r = p.getBoundingClientRect();
    left = Math.max(left, r.left);
    right = Math.min(right, r.right);
  }
  return { left, right };
}

/**
 * Opens a trigger's panel to the other side when it doesn't fit on the asked-for one and does fit
 * on the other (`start`: its left edge on the trigger's; `end`: its right edge on the trigger's).
 * An `end` menu in the object page's narrow, scrolling side panel would otherwise be clipped on
 * the left. Sets `data-flip` on the panel, which Popover.css reads; React leaves it alone.
 */
export default function usePanelAlign(
  open: boolean,
  align: PanelAlign,
  triggerRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    const panel = panelRef.current;
    if (!open || !trigger || !panel) return;
    const t = trigger.getBoundingClientRect();
    const width = panel.getBoundingClientRect().width;
    const { left, right } = clipEdges(panel);
    const fits = (a: PanelAlign) => (a === 'start' ? t.left + width <= right : t.right - width >= left);
    panel.toggleAttribute('data-flip', !fits(align) && fits(align === 'start' ? 'end' : 'start'));
  }, [open, align, triggerRef, panelRef]);
}
