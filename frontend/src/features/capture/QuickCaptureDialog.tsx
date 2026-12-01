import { Component, lazy, Suspense, useState, type ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { useIsMobile } from '../../breakpoints';
import { reportError } from '../../lib/reportError';
import AdaptiveDialog from '../../components/ui/AdaptiveDialog';
import Button from '../../components/ui/Button';
import EmptyState from '../../components/ui/EmptyState';
import Kbd from '../../components/ui/Kbd';
import Skeleton from '../../components/Skeleton';
import './QuickCapture.css';

// The form pulls in the BlockNote editor: load it only when the dialog opens (check-bundle.mjs).
const loadForm = () => import('./QuickCaptureForm');

/**
 * Keeps a failed form chunk or a form render error inside the dialog. The provider sits above the
 * route's boundary, and the app-wide one would reload the page (losing the page's unsaved state).
 */
class FormBoundary extends Component<{ onRetry: () => void; onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    reportError(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert">
        <EmptyState
          icon={CircleAlert}
          title="Couldn't load quick capture"
          description="Check your connection and try again."
          action={(
            <div className="app-capture-retry">
              <Button variant="primary" onClick={() => { this.setState({ failed: false }); this.props.onRetry(); }}>Retry</Button>
              <Button onClick={this.props.onClose}>Close</Button>
            </div>
          )}
        />
      </div>
    );
  }
}

export interface QuickCaptureDialogProps {
  onClose: () => void;
}

/** Board 06: a 600 px dialog (a large sheet on phones) with the capture form. */
export default function QuickCaptureDialog({ onClose }: QuickCaptureDialogProps) {
  const mobile = useIsMobile();
  // React.lazy keeps a rejected import: Retry needs a fresh lazy component to import again.
  const [QuickCaptureForm, setForm] = useState(() => lazy(loadForm));
  return (
    <AdaptiveDialog open onClose={onClose} title="Quick capture" titleHidden size="capture" detent="large" className="app-capture">
      {/* The dialog's name is its hidden title; this is the visible header of board 06. A sheet shows its own. */}
      {!mobile && (
        <div className="app-capture-header" aria-hidden="true">
          <span className="app-capture-title">Quick capture</span>
          <Kbd keys={['Esc']} />
        </div>
      )}
      <FormBoundary onRetry={() => setForm(() => lazy(loadForm))} onClose={onClose}>
        <Suspense fallback={<Skeleton kind="text" />}>
          <QuickCaptureForm variant="dialog" onDone={onClose} />
        </Suspense>
      </FormBoundary>
    </AdaptiveDialog>
  );
}
