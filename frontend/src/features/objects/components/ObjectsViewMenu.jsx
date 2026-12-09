import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bookmark, BookmarkPlus, Check, Rows3, Rows4, SlidersHorizontal, Trash2 } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Dialog from '../../../components/ui/Dialog';
import Field from '../../../components/ui/Field';
import Input from '../../../components/ui/Input';
import Menu from '../../../components/ui/Menu';

/**
 * The "View" menu: list density, "Save view…" (the current filters, under a name; saved views are
 * listed here and pinned in the sidebar), and the saved views to open or delete.
 */
export default function ObjectsViewMenu({ listDensity, setListDensity, savedViews, saveCurrentView, deleteSavedView }) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const nameRef = useRef(null);
  const density = (value, label, icon) => ({
    id: `density-${value}`,
    label: listDensity === value ? `${label} (current)` : label,
    icon: listDensity === value ? Check : icon,
    onSelect: () => setListDensity(value),
  });
  const items = [
    density('compact', 'Compact', Rows4),
    density('comfortable', 'Comfy', Rows3),
    'separator',
    { id: 'save', label: 'Save view…', icon: BookmarkPlus, onSelect: () => { setName(''); setSaving(true); } },
    ...savedViews.map((v) => ({ id: `open-${v.id}`, label: v.name, icon: Bookmark, onSelect: () => navigate(`/objects?view=${encodeURIComponent(v.id)}`) })),
    ...savedViews.map((v) => ({ id: `delete-${v.id}`, label: `Delete “${v.name}”`, icon: Trash2, danger: true, onSelect: () => deleteSavedView(v.id) })),
  ];
  const submit = (e) => {
    e.preventDefault();
    saveCurrentView(name);
    setSaving(false);
  };

  return (
    <>
      <Menu
        align="end"
        items={items}
        trigger={(p) => (
          <Button size="sm" {...p}>
            <SlidersHorizontal size={16} aria-hidden="true" />
            View
          </Button>
        )}
      />
      <Dialog
        open={saving}
        onClose={() => setSaving(false)}
        size="sm"
        title="Save view"
        description="Saves the current filters. Saved views are listed here and pinned in the sidebar."
        initialFocusRef={nameRef}
      >
        <form onSubmit={submit} className="objects-save-view">
          <Field label="Name">
            {(f) => <Input ref={nameRef} id={f.id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Saved view" />}
          </Field>
          <div className="objects-save-view-actions">
            <Button onClick={() => setSaving(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
