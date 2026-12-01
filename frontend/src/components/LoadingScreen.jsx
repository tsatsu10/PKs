import Skeleton from './Skeleton';

/**
 * Full-screen loading state used by route lazy-load fallback and ProtectedRoute auth check.
 * Single source of truth for "app loading" UI: skeleton text (board 38), not a spinner.
 */
export default function LoadingScreen() {
  return (
    <div className="loading-screen" role="status" aria-live="polite" aria-label="Loading">
      <Skeleton kind="text" />
    </div>
  );
}
