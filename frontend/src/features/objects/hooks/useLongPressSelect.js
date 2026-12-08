import { useEffect, useRef } from 'react';

const HOLD_MS = 500;
/** Further than this, the finger is scrolling, not pressing. */
const MOVE_PX = 10;
/** On the element around the rows while a press is pending: no text selection or link callout. */
const PRESSING = 'all-objects-pressing';

const rowOf = (target) => target.closest?.('[data-object-index]') ?? null;

/**
 * Selection by touch (M48), for the handlers of the element around the rows (each row carries
 * data-object-index, its place in `objects`, in all three layouts):
 * - a 500 ms press on a row selects it, which starts selection mode; moving, lifting, a
 *   cancelled pointer (the browser scrolling) or a second finger before then leaves it a tap;
 * - the click that ends the press is swallowed, so the row doesn't open;
 * - while selecting, a tap on a row adds or removes it instead of opening it.
 * A mouse keeps its clicks and text selection, and keyboard users keep the row checkboxes and
 * the list keys: a click with detail 0 (Enter, a screen reader) is never taken.
 */
export function useLongPressSelect({ objects, selectedIds, toggleSelect }) {
  const press = useRef(null);
  const fired = useRef(false);
  const touch = useRef(false);

  const cancel = () => {
    if (!press.current) return;
    clearTimeout(press.current.timer);
    press.current.el.classList.remove(PRESSING);
    press.current = null;
  };
  useEffect(() => cancel, []);

  const onPointerDown = (e) => {
    fired.current = false;
    if (press.current) {
      cancel();
      return;
    }
    touch.current = e.pointerType !== 'mouse';
    const obj = touch.current ? objects[Number(rowOf(e.target)?.dataset.objectIndex)] : null;
    if (!obj) return;
    const el = e.currentTarget;
    const timer = setTimeout(() => {
      cancel();
      fired.current = true;
      if (!selectedIds.has(obj.id)) toggleSelect(obj.id);
    }, HOLD_MS);
    el.classList.add(PRESSING);
    press.current = { timer, el, id: e.pointerId, x: e.clientX, y: e.clientY };
  };

  const onPointerMove = (e) => {
    const p = press.current;
    if (p && p.id === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX) cancel();
  };

  // Only the pressing pointer ends the press.
  const onPointerEnd = (e) => {
    if (press.current?.id === e.pointerId) cancel();
  };

  const onClickCapture = (e) => {
    // detail 0: a click from the keyboard or a screen reader, which opens the row as before.
    const fromPointer = e.detail > 0;
    if (fired.current) {
      fired.current = false;
      if (fromPointer) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
    if (selectedIds.size === 0 || !touch.current || !fromPointer || e.target.closest('input, label')) return;
    const obj = objects[Number(rowOf(e.target)?.dataset.objectIndex)];
    if (!obj) return;
    e.preventDefault();
    e.stopPropagation();
    toggleSelect(obj.id);
  };

  // A long press would open the browser's link menu too.
  const onContextMenu = (e) => {
    if (press.current || fired.current) e.preventDefault();
  };

  return { onPointerDown, onPointerMove, onPointerUp: onPointerEnd, onPointerCancel: onPointerEnd, onClickCapture, onContextMenu };
}
