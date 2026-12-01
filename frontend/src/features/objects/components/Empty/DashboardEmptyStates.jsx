import { FileText, SearchX } from 'lucide-react';
import Button, { ButtonLink } from '../../../../components/ui/Button';
import EmptyState from '../../../../components/ui/EmptyState';
import Kbd from '../../../../components/ui/Kbd';

/** No results for the current filters; the filter bar above still shows them, removable. */
export function DashboardEmptyNoResults({ onClearAll }) {
  return (
    <section aria-label="No results">
      <EmptyState
        icon={SearchX}
        title="No objects match"
        description={<p>Try removing a filter or broadening your search.</p>}
        action={<Button variant="primary" onClick={onClearAll}>Clear all filters</Button>}
      />
    </section>
  );
}

/**
 * First-run empty library (0 objects, no filters).
 */
export function DashboardEmptyFirstRun() {
  return (
    <section aria-label="Get started">
      <EmptyState
        icon={FileText}
        title="Start your rhythm"
        description={
          <p>
            Capture ideas, tend what matters, close what is done. Create your first object with <Kbd keys={['mod', 'N']} /> or the button below.
          </p>
        }
        action={<ButtonLink to="/objects/new" variant="primary">Create your first object</ButtonLink>}
      />
    </section>
  );
}
