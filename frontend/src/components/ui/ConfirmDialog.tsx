import { useId, useRef, type ReactNode } from 'react';
import { CircleHelp, Trash2, type LucideIcon } from 'lucide-react';
import Button from './Button';
import Dialog from './Dialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  /** Shown in the leading circle. Defaults to a trash can when `danger`, else a question mark. */
  icon?: LucideIcon;
  /** While the confirmed action runs: Confirm ignores clicks (it stays focusable, so focus isn't lost). */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** A 480 px Dialog asking one question. Cancel gets focus first, and every dismissal cancels. */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  icon,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const messageId = useId();
  const Icon = icon ?? (danger ? Trash2 : CircleHelp);
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      icon={<Icon size={18} />}
      className={danger ? 'ui-dialog--danger' : undefined}
      describedBy={messageId}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} onClick={onCancel}>{cancelLabel}</Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            aria-disabled={busy || undefined}
            aria-busy={busy || undefined}
            onClick={busy ? undefined : onConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div id={messageId}>{message}</div>
    </Dialog>
  );
}
