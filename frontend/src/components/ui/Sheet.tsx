import { useId, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import IconButton from './IconButton';
import { ModalDepthContext, useModalBehavior } from './useModalBehavior';
import './Spinner.css'; // .ui-visually-hidden
import './Dialog.css';
import './Sheet.css';

export type SheetCloseReason = 'escape' | 'scrim' | 'drag' | 'close-button';

export interface SheetProps {
  open: boolean;
  onClose: (reason: SheetCloseReason) => void;
  title: string;
  /** The title is for assistive tech only: no visible header or Close button, as in Dialog. */
  titleHidden?: boolean;
  description?: string;
  /** Id of an element in the body that describes the sheet, when `description` is not used. */
  describedBy?: string;
  /** Leading 36 px icon circle beside the title, as in Dialog. */
  icon?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
  detent?: 'medium' | 'large';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** false: no grabber, so the sheet keeps its detent and closes only by Escape, the scrim or the body's own control. */
  grabber?: boolean;
  /** See DialogProps.scrollableBody. */
  scrollableBody?: boolean;
  children?: ReactNode;
}

const CLOSE_DISTANCE = 80;
const CLOSE_SPEED = 0.5;
const MIN_FLING = 24;

/** Bottom sheet for mobile. Same modal behaviour as Dialog; the grabber resizes it or drags it shut. */
export default function Sheet({
  open,
  onClose,
  title,
  titleHidden = false,
  description,
  describedBy,
  icon,
  initialFocusRef,
  className,
  detent: initialDetent = 'medium',
  leading,
  trailing,
  grabber = true,
  scrollableBody = false,
  children,
}: SheetProps) {
  const titleId = useId();
  const ownDescriptionId = useId();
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
    initialFocusRef,
    focusScopeRef: bodyRef,
  });

  if (!open) {
    if (toggled) setToggled(false);
    return null;
  }
  const detent = toggled === (initialDetent === 'medium') ? 'large' : 'medium';
  const descriptionId = description ? ownDescriptionId : describedBy;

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
          aria-describedby={descriptionId}
          tabIndex={-1}
          className={className ? `ui-sheet ${className}` : 'ui-sheet'}
          data-detent={detent}
        >
          {grabber && (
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
          )}
          {titleHidden ? (
            <>
              <h2 id={titleId} className="ui-visually-hidden">{title}</h2>
              {description && <p id={descriptionId} className="ui-visually-hidden">{description}</p>}
            </>
          ) : (
            <div className="ui-dialog-header">
              {leading}
              {icon && <span className="ui-dialog-icon" aria-hidden="true">{icon}</span>}
              <div className="ui-dialog-heading">
                <h2 id={titleId} className="ui-dialog-title">{title}</h2>
                {description && <p id={descriptionId} className="ui-dialog-description">{description}</p>}
              </div>
              {trailing}
              <IconButton label="Close" icon={X} onClick={() => onClose('close-button')} />
            </div>
          )}
          <div
            ref={bodyRef}
            className="ui-dialog-body"
            {...(scrollableBody && { role: 'region', tabIndex: 0, 'aria-labelledby': titleId })}
          >
            {children}
          </div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    container,
  );
}
