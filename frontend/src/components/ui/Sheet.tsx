import { useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import IconButton from './IconButton';
import { ModalDepthContext, useModalBehavior } from './useModalBehavior';
import './Dialog.css';
import './Sheet.css';

export type SheetCloseReason = 'escape' | 'scrim' | 'drag' | 'close-button';

export interface SheetProps {
  open: boolean;
  onClose: (reason: SheetCloseReason) => void;
  title: string;
  detent?: 'medium' | 'large';
  leading?: ReactNode;
  trailing?: ReactNode;
  children?: ReactNode;
}

const CLOSE_DISTANCE = 80;
const CLOSE_SPEED = 0.5;
const MIN_FLING = 24;

/** Bottom sheet for mobile. Same modal behaviour as Dialog; the grabber resizes it or drags it shut. */
export default function Sheet({ open, onClose, title, detent: initialDetent = 'medium', leading, trailing, children }: SheetProps) {
  const titleId = useId();
  const [container] = useState(() => document.createElement('div'));
  const [toggled, setToggled] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number } | null>(null);
  const dragged = useRef(false);

  useLayoutEffect(() => {
    if (!open) return undefined;
    document.body.appendChild(container);
    return () => {
      container.remove();
    };
  }, [open, container]);

  const depth = useModalBehavior(panelRef, {
    open,
    onEscape: () => onClose('escape'),
    focusScopeRef: bodyRef,
  });

  if (!open) {
    if (toggled) setToggled(false);
    return null;
  }
  const detent = toggled === (initialDetent === 'medium') ? 'large' : 'medium';

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    drag.current = { y: e.clientY, t: e.timeStamp };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragged.current = false;
  };
  const onPointerUp = (e: PointerEvent<HTMLButtonElement>) => {
    const start = drag.current;
    drag.current = null;
    if (!start) return;
    const dy = e.clientY - start.y;
    const speed = dy / Math.max(e.timeStamp - start.t, 1);
    dragged.current = Math.abs(dy) > 8;
    if (dy > CLOSE_DISTANCE || (dy > MIN_FLING && speed > CLOSE_SPEED)) onClose('drag');
  };

  return createPortal(
    <ModalDepthContext.Provider value={depth}>
      <div className="ui-sheet-layer">
        <div role="presentation" className="ui-dialog-backdrop" onClick={() => onClose('scrim')} />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="ui-sheet"
          data-detent={detent}
        >
          <button
            type="button"
            className="ui-sheet-grabber"
            aria-label="Resize sheet"
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { drag.current = null; }}
            onClick={() => {
              if (dragged.current) {
                dragged.current = false;
                return;
              }
              setToggled((t) => !t);
            }}
          />
          <div className="ui-dialog-header">
            {leading}
            <h2 id={titleId} className="ui-dialog-title">{title}</h2>
            {trailing}
            <IconButton label="Close" icon={X} onClick={() => onClose('close-button')} />
          </div>
          <div ref={bodyRef} className="ui-dialog-body">{children}</div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    container,
  );
}
