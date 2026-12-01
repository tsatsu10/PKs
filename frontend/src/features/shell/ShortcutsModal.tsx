import { getAllShortcutRows, SHORTCUT_GROUP_LABELS } from '../../lib/keyboardMap';
import Dialog from '../../components/ui/Dialog';
import Kbd from '../../components/ui/Kbd';
import './ShortcutsModal.css';

export interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

/** The keyboard shortcuts reference (board 39): a 940 px dialog in three columns. Opened with `?`. */
export default function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const rows = getAllShortcutRows();
  const groups = Object.entries(SHORTCUT_GROUP_LABELS).map(([id, label]) => ({ id, label, rows: rows.filter((r) => r.group === id) }));
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Keyboard shortcuts"
      description="Press ? any time (not while typing). Esc to close."
      size="lg"
      scrollableBody
    >
      <div className="app-shortcuts">
        {groups.map((group) => (
          <section key={group.id} aria-labelledby={`app-shortcuts-${group.id}`}>
            <h3 id={`app-shortcuts-${group.id}`} className="app-shortcuts-heading">{group.label}</h3>
            <ul className="app-shortcuts-list">
              {group.rows.map(({ keys, description }) => (
                <li key={description} className="app-shortcuts-row">
                  <span>{description}</span>
                  <span className="app-shortcuts-keys">
                    {keys.map((chord) => <Kbd key={chord.join('+')} keys={chord} />)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Dialog>
  );
}
