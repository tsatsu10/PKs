import { useIsMobile } from '../../breakpoints';
import Dialog, { type DialogProps } from './Dialog';
import Sheet, { type SheetCloseReason } from './Sheet';

export type AdaptiveDialogProps = DialogProps & {
  detent?: 'medium' | 'large';
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
};

/** A Sheet on phones, a Dialog on larger screens. Sheet reasons that Dialog lacks map to 'backdrop'. */
export default function AdaptiveDialog({ detent, leading, trailing, ...props }: AdaptiveDialogProps) {
  const mobile = useIsMobile();
  if (!mobile) return <Dialog {...props} />;
  const { open, onClose, title, footer, children } = props;
  const toDialogReason = (r: SheetCloseReason) => (r === 'escape' || r === 'close-button' ? r : 'backdrop');
  return (
    <Sheet open={open} onClose={(r) => onClose(toDialogReason(r))} title={title} detent={detent} leading={leading} trailing={trailing}>
      {children}
      {footer && <div className="ui-dialog-footer">{footer}</div>}
    </Sheet>
  );
}
