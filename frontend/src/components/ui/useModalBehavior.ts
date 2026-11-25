import { createContext, useContext, useEffect, useId, useRef, type RefObject } from 'react';
import { isTopDialog, popDialog, pushDialog } from './dialogStack';

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),summary';

/** Focusable elements the user can reach: not inside hidden or inert content (e.g. inactive tab panels). */
function focusables(scope: HTMLElement | null): HTMLElement[] {
  if (!scope) return [];
  return Array.from(scope.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => !el.closest('[hidden],[inert]'));
}

/** Nesting depth, so a modal opened from inside another ranks above it. Provide the hook's return value. */
export const ModalDepthContext = createContext(0);

export interface ModalBehaviorOptions {
  open: boolean;
  /** Escape pressed while this modal is on top, and no handler inside already handled it. */
  onEscape: () => void;
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Where to look for the first focusable when initialFocusRef is unset. Defaults to the modal itself. */
  focusScopeRef?: RefObject<HTMLElement | null>;
}

/**
 * Modal focus and page lock for the element in `ref` (it needs tabIndex={-1}): initial focus,
 * Tab trap, focus restore on close, Escape, and through dialogStack the scroll lock and `inert` on
 * #root. Returns this modal's depth, for <ModalDepthContext.Provider>.
 *
 * The keydown listener sits on the modal's outermost ancestor below <body> (its portal container, or
 * the React root), after React's own listener there, so React handlers inside still run while page
 * shortcuts on document never see the key.
 */
export function useModalBehavior(
  ref: RefObject<HTMLElement | null>,
  { open, onEscape, initialFocusRef, focusScopeRef }: ModalBehaviorOptions,
): number {
  const id = useId();
  const depth = useContext(ModalDepthContext) + 1;
  const onEscapeRef = useRef(onEscape);
  useEffect(() => {
    onEscapeRef.current = onEscape;
  });

  useEffect(() => {
    const modal = ref.current;
    if (!open || !modal) return undefined;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    pushDialog(id, depth);
    if (isTopDialog(id)) {
      const target = initialFocusRef?.current ?? focusables(focusScopeRef?.current ?? modal)[0] ?? modal;
      target.focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      e.stopPropagation();
      if (!isTopDialog(id)) return;
      if (e.key === 'Escape') {
        if (e.defaultPrevented) return;
        e.preventDefault();
        onEscapeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const items = focusables(modal);
      if (items.length === 0) {
        e.preventDefault();
        modal.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      const outside = !active || active === modal || !modal.contains(active);
      if (e.shiftKey && (active === first || outside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || outside)) {
        e.preventDefault();
        first.focus();
      }
    };
    let host: HTMLElement = modal;
    while (host.parentElement && host.parentElement !== document.body) host = host.parentElement;
    host.addEventListener('keydown', onKeyDown);

    return () => {
      host.removeEventListener('keydown', onKeyDown);
      popDialog(id);
      // Wait until every modal in this commit has cleaned up: a parent and its confirm unmount
      // together parent-first, and focus() into a still-inert #root does nothing in a browser.
      queueMicrotask(() => {
        if (previous?.isConnected) previous.focus();
      });
    };
  }, [open, id, depth, ref, initialFocusRef, focusScopeRef]);

  return depth;
}
