import { useId, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import Tabs, { type TabItem } from '../../components/ui/Tabs';

/** The side panel's tabs, in order; each id is a `?panel=` value. */
export const PANELS = [
  { id: 'connections', label: 'Connections' },
  { id: 'properties', label: 'Properties' },
  { id: 'files', label: 'Files' },
  { id: 'history', label: 'History' },
] as const;

export type PanelId = (typeof PANELS)[number]['id'];

type Props = {
  /** In order; each id is a `?panel=` value (connections, properties, files, history). */
  tabs: TabItem[];
  /** The action row above the tabs (none when null: New object's phone bar holds them instead). */
  actions: ReactNode;
  /** Replaces the tabs and their bodies (e.g. "Run a prompt"); the action row stays. */
  mode?: ReactNode;
};

/**
 * The object page's side panel (board 03): an action row, then tabs. The active tab lives in
 * `?panel=`, so a link can open one; without it (or with an unknown one) the first tab is active.
 */
export default function SidePanel({ tabs, actions, mode }: Props) {
  const [params, setParams] = useSearchParams();
  const asked = params.get('panel');
  const active = tabs.some((t) => t.id === asked) ? asked! : tabs[0]?.id;
  const select = (id: string) => {
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('panel', id);
      return next;
    }, { replace: true });
  };
  return (
    <div className="object-side-panel">
      {actions != null && <div className="object-side-actions">{actions}</div>}
      {mode ?? <Tabs label="Details" tabs={tabs} value={active} onChange={select} />}
    </div>
  );
}

type SectionProps = { title: string; actions?: ReactNode; id?: string; children: ReactNode };

/** A titled block inside a tab: "Backlinks · 3", "Version history" + Save version, and so on. */
export function PanelSection({ title, actions, id, children }: SectionProps) {
  const headingId = useId();
  return (
    <section id={id} className="object-panel-section" aria-labelledby={headingId}>
      <div className="object-panel-head">
        <h2 id={headingId} className="object-panel-title">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}
