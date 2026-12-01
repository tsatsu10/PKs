import { lazy, Suspense } from 'react';
import { useIsMobile } from '../../breakpoints';
import AdaptiveDialog from '../../components/ui/AdaptiveDialog';
import Kbd from '../../components/ui/Kbd';
import Skeleton from '../../components/Skeleton';
import './QuickCapture.css';

// The form pulls in the BlockNote editor: load it only when the dialog opens (check-bundle.mjs).
const QuickCaptureForm = lazy(() => import('./QuickCaptureForm'));

export interface QuickCaptureDialogProps {
  onClose: () => void;
}

/** Board 06: a 600 px dialog (a large sheet on phones) with the capture form. */
export default function QuickCaptureDialog({ onClose }: QuickCaptureDialogProps) {
  const mobile = useIsMobile();
  return (
    <AdaptiveDialog open onClose={onClose} title="Quick capture" titleHidden size="capture" detent="large" className="app-capture">
      {/* The dialog's name is its hidden title; this is the visible header of board 06. A sheet shows its own. */}
      {!mobile && (
        <div className="app-capture-header" aria-hidden="true">
          <span className="app-capture-title">Quick capture</span>
          <Kbd keys={['Esc']} />
        </div>
      )}
      <Suspense fallback={<Skeleton kind="text" />}>
        <QuickCaptureForm variant="dialog" onDone={onClose} />
      </Suspense>
    </AdaptiveDialog>
  );
}
