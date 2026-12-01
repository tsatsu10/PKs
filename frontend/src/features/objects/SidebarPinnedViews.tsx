import { useId } from 'react';
import { useLocation } from 'react-router-dom';
import { Bookmark } from 'lucide-react';
import NavItem from '../../components/ui/NavItem';
import { useSavedViews } from './savedViews';

/**
 * The sidebar's "Pinned views" group: each saved view links to All objects with that view applied.
 * Renders nothing until a view is saved. Uses the sidebar's own group classes (AppLayout.css).
 */
export default function SidebarPinnedViews({ collapsed = false }: { collapsed?: boolean }) {
  const { views } = useSavedViews();
  const { search } = useLocation();
  const headingId = useId();
  if (views.length === 0) return null;
  const current = new URLSearchParams(search).get('view');
  return (
    <div role="group" aria-labelledby={headingId} className="app-sidebar-group">
      <h2 id={headingId} className={collapsed ? 'ui-visually-hidden' : 'app-sidebar-heading'}>Pinned views</h2>
      <ul className="app-sidebar-list">
        {views.map((v) => (
          <li key={v.id}>
            <NavItem
              to={`/objects?view=${encodeURIComponent(v.id)}`}
              label={v.name}
              icon={Bookmark}
              collapsed={collapsed}
              isActive={(p) => p === '/objects' && current === v.id}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
