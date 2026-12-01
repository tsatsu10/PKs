import { useIsMobile } from '../../breakpoints';
import Dialog, { type DialogProps } from './Dialog';
import Sheet, { type SheetCloseReason } from './Sheet';

export type AdaptiveDialogProps = DialogProps & {
  detent?: 'medium' | 'large';
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
};

/**
 * A Sheet on phones, a Dialog on larger screens. Sheet reasons that Dialog lacks map to 'backdrop'.
 * The Sheet keeps description, describedBy, icon, initialFocusRef and className; `size` and
 * `variant` are desktop-only (a sheet is always full width). `detent`, `leading` and `trailing`
 * are mobile-only.
 */
export default function AdaptiveDialog({ detent, leading, trailing, ...props }: AdaptiveDialogProps) {
  const mobile = useIsMobile();
  if (!mobile) return <Dialog {...props} />;
  const { open, onClose, title, description, describedBy, icon, initialFocusRef, className, footer, scrollableBody, children } = props;
  const toDialogReason = (r: SheetCloseReason) => (r === 'escape' || r === 'close-button' ? r : 'backdrop');
  return (
    <Sheet
      open={open}
      onClose={(r) => onClose(toDialogReason(r))}
      title={title}
      description={description}
      describedBy={describedBy}
      icon={icon}
      initialFocusRef={initialFocusRef}
      className={className}
      detent={detent}
      leading={leading}
      trailing={trailing}
      scrollableBody={scrollableBody}
    >
      {children}
      {footer && <div className="ui-dialog-footer">{footer}</div>}
    </Sheet>
  );
}
