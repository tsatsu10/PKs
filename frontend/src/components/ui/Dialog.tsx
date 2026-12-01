import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import IconButton from './IconButton';
import { ModalDepthContext, useModalBehavior } from './useModalBehavior';
import './Spinner.css'; // .ui-visually-hidden
import './Dialog.css';

export type DialogCloseReason = 'escape' | 'backdrop' | 'close-button';

export interface DialogProps {
  open: boolean;
  onClose: (reason: DialogCloseReason) => void;
  title: string;
  /** The title is for assistive tech only: no visible header or Close button. The body must offer a way to close (Escape always works). */
  titleHidden?: boolean;
  description?: string;
  /** Id of an element in the body that describes the dialog, when `description` is not used. */
  describedBy?: string;
  variant?: 'center' | 'drawer';
  /** Widths: sm 480, md 560, capture 600, palette 640, wide 760, lg 940. */
  size?: 'sm' | 'md' | 'lg' | 'capture' | 'palette' | 'wide';
  /** Leading 36 px icon circle beside the title (ConfirmDialog). */
  icon?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  footer?: ReactNode;
  /** The body scrolls and holds nothing focusable: make it a labelled, focusable region so a keyboard user can scroll it. Leave off for forms. */
  scrollableBody?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * Modal dialog or drawer. Focus, Escape, scroll lock and `inert` on #root come from
 * useModalBehavior. Each dialog portals into its own container in <body>.
 */
export default function Dialog({
  open,
  onClose,
  title,
  titleHidden = false,
  description,
  describedBy,
  variant = 'center',
  size = 'md',
  icon,
  initialFocusRef,
  footer,
  scrollableBody = false,
  className,
  children,
}: DialogProps) {
  const id = useId();
  const [container] = useState(() => document.createElement('div'));
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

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

  if (!open) return null;

  const titleId = `${id}-title`;
  const descriptionId = description ? `${id}-description` : describedBy;
  const panelClass = [
    'ui-dialog-panel',
    `ui-dialog-panel--${variant}`,
    variant === 'center' ? `ui-dialog-panel--${size}` : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return createPortal(
    <ModalDepthContext.Provider value={depth}>
      <div className={`ui-dialog-layer ui-dialog-layer--${variant}`}>
        <div role="presentation" className="ui-dialog-backdrop" onClick={() => onClose('backdrop')} />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descriptionId}
          tabIndex={-1}
          className={panelClass}
        >
          {titleHidden ? (
            <>
              <h2 id={titleId} className="ui-visually-hidden">{title}</h2>
              {description && <p id={descriptionId} className="ui-visually-hidden">{description}</p>}
            </>
          ) : (
            <div className="ui-dialog-header">
              {icon && <span className="ui-dialog-icon" aria-hidden="true">{icon}</span>}
              <div className="ui-dialog-heading">
                <h2 id={titleId} className="ui-dialog-title">{title}</h2>
                {description && <p id={descriptionId} className="ui-dialog-description">{description}</p>}
              </div>
              <IconButton label="Close" icon={X} onClick={() => onClose('close-button')} />
            </div>
          )}
          <div
            ref={bodyRef}
            className="ui-dialog-body"
            {...(scrollableBody && { role: 'region', tabIndex: 0, 'aria-labelledby': titleId })}
          >{children}</div>
          {footer && <div className="ui-dialog-footer">{footer}</div>}
        </div>
      </div>
    </ModalDepthContext.Provider>,
    container,
  );
}
