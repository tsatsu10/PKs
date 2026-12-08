import { useEffect, useRef } from 'react';

const HOLD_MS = 500;
/** Further than this, the finger is scrolling, not pressing. */
const MOVE_PX = 10;

const rowOf = (target) => target.closest?.('[data-object-index]') ?? null;

/**
 * Selection by touch (M48), for the handlers of the element around the rows (each row carries
 * data-object-index, its place in `objects`, in all three layouts):
 * - a 500 ms press on a row selects it, which starts selection mode; moving, lifting or a
 *   cancelled pointer (the browser scrolling) before then leaves it a tap;
 * - the click that ends the press is swallowed, so the row doesn't open;
 * - while selecting, a tap on a row adds or removes it instead of opening it.
 * A mouse keeps its clicks and text selection, and keyboard users keep the row checkboxes and
 * the list keys: none of this applies to them.
 */
export function useLongPressSelect({ objects, selectedIds, toggleSelect }) {
  const press = useRef(null);
  const fired = useRef(false);
  const touch = useRef(false);

  const cancel = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancel, []);

  const onPointerDown = (e) => {
    cancel();
    fired.current = false;
    touch.current = e.pointerType !== 'mouse';
    const obj = touch.current ? objects[Number(rowOf(e.target)?.dataset.objectIndex)] : null;
    if (!obj) return;
    const timer = setTimeout(() => {
      press.current = null;
      fired.current = true;
      if (!selectedIds.has(obj.id)) toggleSelect(obj.id);
    }, HOLD_MS);
    press.current = { timer, x: e.clientX, y: e.clientY };
  };

  const onPointerMove = (e) => {
    const p = press.current;
    if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > MOVE_PX) cancel();
  };

  const onClickCapture = (e) => {
    if (fired.current) {
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    // detail 0: a click from the keyboard, which opens the row as before.
    if (selectedIds.size === 0 || !touch.current || e.detail === 0 || e.target.closest('input, label')) return;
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

  return { onPointerDown, onPointerMove, onPointerUp: cancel, onPointerCancel: cancel, onClickCapture, onContextMenu };
}
