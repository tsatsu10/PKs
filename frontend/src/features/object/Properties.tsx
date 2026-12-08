import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Menu from '../../components/ui/Menu';
import Select from '../../components/ui/Select';
import { OBJECT_STATUSES, OBJECT_TYPES, formatObjectTypeLabel } from '../../constants';
import { isoToDateTimeLocal, dateTimeLocalToIso } from '../../lib/datetime';
import { browserTimeZone } from '../../lib/timezone';
import { PanelSection } from './SidePanel';
import type { SaveFields } from './save/saveQueue';
import type { ObjectRow } from './types';

type Initial = Pick<ObjectRow, 'type' | 'status' | 'source' | 'due_at' | 'remind_at' | 'cover_url'>;
type Props = {
  object: ObjectRow;
  initial: Initial;
  isOwner: boolean;
  onChange: (fields: SaveFields) => void;
  /** The Domain and Tags rows (Taxonomy), placed after Type. */
  taxonomy?: ReactNode;
  /** The profile's timezone, which the chips under the title use. */
  profileTimeZone?: string | null;
};
type Optional = 'due_at' | 'remind_at' | 'source' | 'cover_url';

const orNull = (v: string) => (v.trim() === '' ? null : v.trim());
const localTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * The Properties tab (board 17): a label/value grid. Status and Type, Domain and Tags, then the
 * optional Due, Reminder, Source and Cover URL, which stay behind "+ Add property" while empty.
 * Shared editors may change the source only (the database guard rejects the rest), so they see
 * the others as text. Uncontrolled: it reads `initial` once.
 */
export default function Properties({ object, initial, isOwner, onChange, taxonomy, profileTimeZone }: Props) {
  const id = useId();
  const isBookmark = object.type === 'bookmark';
  // datetime-local takes this device's time; the chips show the profile zone. Say which when they differ.
  const tz = browserTimeZone();
  const tzHelp = `${tz} (${profileTimeZone && profileTimeZone !== tz ? 'this device' : 'your timezone'})`;
  const labels: Record<Optional, string> = { due_at: 'Due', remind_at: 'Reminder', source: isBookmark ? 'URL' : 'Source', cover_url: 'Cover URL' };
  const [added, setAdded] = useState<Optional[]>([]);
  const [focusField, setFocusField] = useState<Optional | null>(null);
  const inputs = useRef(new Map<Optional, HTMLInputElement>());
  useEffect(() => {
    if (focusField) inputs.current.get(focusField)?.focus();
  }, [focusField]);

  const shown = (f: Optional) => added.includes(f) || !!initial[f] || (f === 'source' && isBookmark);
  const editable = (f: Optional) => isOwner || f === 'source';
  const addable = (['due_at', 'remind_at', 'source', 'cover_url'] as Optional[]).filter((f) => !shown(f) && editable(f));
  const ref = (f: Optional) => (el: HTMLInputElement | null) => { if (el) inputs.current.set(f, el); else inputs.current.delete(f); };

  const row = (key: string, label: ReactNode, value: ReactNode) => (
    <div key={key} className="object-prop">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
  const label = (f: string, text: string) => <label htmlFor={`${id}-${f}`}>{text}</label>;
  const when = (f: 'due_at' | 'remind_at') => (shown(f) ? row(f, isOwner ? label(f, labels[f]) : labels[f], isOwner ? (
    <>
      <Input id={`${id}-${f}`} ref={ref(f)} type="datetime-local" aria-describedby={`${id}-${f}-tz`} defaultValue={isoToDateTimeLocal(initial[f])}
        onChange={(e) => onChange({ [f]: dateTimeLocalToIso(e.target.value) })} />
      <p id={`${id}-${f}-tz`} className="object-prop-help">{tzHelp}</p>
    </>
  ) : localTime(initial[f])) : null);

  return (
    <PanelSection title={`${capitalise(formatObjectTypeLabel(object.type))} properties`}>
      <dl className="object-props">
        {row('status', isOwner ? label('status', 'Status') : 'Status', isOwner ? (
          <Select id={`${id}-status`} defaultValue={initial.status || 'active'} onChange={(e) => onChange({ status: e.target.value })}>
            {(OBJECT_STATUSES as string[]).map((s) => <option key={s} value={s}>{capitalise(s)}</option>)}
          </Select>
        ) : capitalise(initial.status || 'active'))}
        {row('type', isOwner ? label('type', 'Type') : 'Type', isOwner ? (
          <Select id={`${id}-type`} defaultValue={initial.type} onChange={(e) => onChange({ type: e.target.value })}>
            {(OBJECT_TYPES as string[]).map((t) => <option key={t} value={t}>{capitalise(formatObjectTypeLabel(t))}</option>)}
          </Select>
        ) : capitalise(formatObjectTypeLabel(initial.type)))}
        {taxonomy}
        {when('due_at')}
        {when('remind_at')}
        {shown('source') && row('source', label('source', labels.source), (
          <Input id={`${id}-source`} ref={ref('source')} type={isBookmark ? 'url' : 'text'} defaultValue={initial.source ?? ''}
            placeholder={isBookmark ? 'https://…' : 'e.g. https://… or book, article'}
            onChange={(e) => onChange({ source: orNull(e.target.value) })} />
        ))}
        {shown('cover_url') && row('cover_url', isOwner ? label('cover_url', labels.cover_url) : labels.cover_url, isOwner ? (
          <Input id={`${id}-cover_url`} ref={ref('cover_url')} type="url" defaultValue={initial.cover_url ?? ''} placeholder="https://…"
            onChange={(e) => onChange({ cover_url: orNull(e.target.value) })} />
        ) : (initial.cover_url ? 'Set' : '—'))}
      </dl>
      {addable.length > 0 && (
        <Menu
          trigger={(p) => <Button {...p} variant="ghost" size="sm" className="object-props-add">+ Add property</Button>}
          items={addable.map((f) => ({ id: f, label: labels[f], onSelect: () => { setAdded((prev) => [...prev, f]); setFocusField(f); } }))}
        />
      )}
    </PanelSection>
  );
}
