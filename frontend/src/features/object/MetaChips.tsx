import Chip from '../../components/ui/Chip';
import { useAuth } from '../../context/AuthContext';
import { shortDate, timeIn } from '../../lib/homeDates';
import { browserTimeZone } from '../../lib/timezone';
import type { Named, ObjectRow } from './types';

/** More domain and tag chips than this collapse to "+N more"; status, due and remind always show. */
const MAX_CHIPS = 8;

type Props = {
  object: Pick<ObjectRow, 'status' | 'due_at' | 'remind_at'>;
  domains: Named[];
  tags: Named[];
  /** Opens a side panel tab: Properties, where these are edited. */
  onAdd: (panel: 'properties') => void;
  /** Viewers get no "+ Add"; "+N more" still opens Properties to read the rest. */
  readOnly?: boolean;
};

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The object's status, domains, #tags, due day and reminder under its title (board 03). */
export default function MetaChips({ object, domains, tags, onAdd, readOnly = false }: Props) {
  const { user } = useAuth() as { user: { timezone?: string | null } | null };
  const tz = user?.timezone || browserTimeZone();
  const named = [
    ...domains.map((d) => ({ key: `d:${d.id}`, label: d.name })),
    ...tags.map((t) => ({ key: `t:${t.id}`, label: `#${t.name}` })),
  ];
  const shown = named.slice(0, MAX_CHIPS);
  const more = named.length - shown.length;
  return (
    <div className="object-chips">
      {object.status && <Chip className={`object-chip-status object-chip-status--${object.status}`}>{capitalise(object.status)}</Chip>}
      {shown.map((c) => <Chip key={c.key}>{c.label}</Chip>)}
      {more > 0 && <Chip tone="outline" onClick={() => onAdd('properties')}>{`+${more} more`}</Chip>}
      {object.due_at && <Chip>{`Due ${shortDate(new Date(object.due_at), tz)}`}</Chip>}
      {object.remind_at && <Chip>{`Remind ${shortDate(new Date(object.remind_at), tz)} ${timeIn(new Date(object.remind_at), tz)}`}</Chip>}
      {!readOnly && <Chip tone="outline" onClick={() => onAdd('properties')}>+ Add</Chip>}
    </div>
  );
}
