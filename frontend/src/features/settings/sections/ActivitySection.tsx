import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import LoadMore from '../../../components/LoadMore';
import QueryError from '../../../components/QueryError';
import { SkeletonList } from '../../../components/Skeleton';
import Card from '../../../components/ui/Card';
import Field from '../../../components/ui/Field';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import { useAuth } from '../../../context/AuthContext';
import { AUDIT_ACTION_LIST } from '../../../constants';
import { useAuditLogs, type AuditRow } from '../../../data/auditLogs';
import { dayKey, daysBetween, shortDate, timeIn } from '../../../lib/homeDates';
import { browserTimeZone } from '../../../lib/timezone';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

type AuditPayload = { title?: unknown; format?: unknown; objectCount?: unknown; to_title?: unknown; name?: unknown };
type Range = 'all' | '7d' | '30d' | 'custom';

const ACTION_LABELS: Record<string, string> = {
  object_create: 'Created',
  object_update: 'Edited',
  object_delete: 'Moved to Trash',
  prompt_run: 'Prompt runs',
  export_run: 'Exports',
  object_delete_permanent: 'Deleted forever',
  object_purged: 'Deleted after 30 days in Trash',
  object_restore: 'Restored from Trash',
  link_add: 'Links added',
  link_remove: 'Links removed',
  tag_add: 'Tags added',
  tag_remove: 'Tags removed',
  domain_add: 'Domains added',
  domain_remove: 'Domains removed',
};

const RANGE_DAYS: Partial<Record<Range, number>> = { '7d': 7, '30d': 30 };

/** YYYY-MM-DD, `days` before `key`. */
const daysBefore = (key: string, days: number) => new Date(Date.parse(`${key}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

const payloadOf = (entry: AuditRow) => (entry.payload && typeof entry.payload === 'object' ? (entry.payload as AuditPayload) : {});

const quoteCut = (v: unknown) => {
  const t = String(v);
  return `“${t.length > 60 ? `${t.slice(0, 60)}…` : t}”`;
};

function quotedTitle(entry: AuditRow): string | null {
  const title = payloadOf(entry).title;
  return title ? quoteCut(title) : null;
}

const quote = (v: unknown, fallback: string) => (v ? quoteCut(v) : fallback);

/** The part after "You": "created “Alpha”", "exported 3 objects as json". */
function sentence(entry: AuditRow): string {
  const p = payloadOf(entry);
  const what = quotedTitle(entry) ?? 'an object';
  switch (entry.action) {
    case 'object_create': return `created ${what}`;
    case 'object_update': return `edited ${what}`;
    case 'object_delete': return `moved ${what} to Trash`;
    case 'object_delete_permanent': return `deleted ${what} forever`;
    case 'object_purged': return `${quotedTitle(entry) ?? 'An object'} was deleted after 30 days in Trash`;
    case 'object_restore': return `restored ${what} from Trash`;
    case 'link_add': return `linked ${what} to ${quote(p.to_title, 'another object')}`;
    case 'link_remove': return `removed a link from ${what}`;
    case 'tag_add': return `tagged ${what} ${quote(p.name, 'a tag')}`;
    case 'tag_remove': return `removed tag ${quote(p.name, 'a tag')} from ${what}`;
    case 'domain_add': return `added ${what} to domain ${quote(p.name, 'a domain')}`;
    case 'domain_remove': return `removed ${what} from domain ${quote(p.name, 'a domain')}`;
    case 'prompt_run': return `ran a prompt on ${what}`;
    case 'export_run': {
      const n = typeof p.objectCount === 'number' ? p.objectCount : null;
      const target = entry.entity_type === 'export_job' && n !== null ? `${n} object${n === 1 ? '' : 's'}` : what;
      return `exported ${target}${p.format ? ` as ${String(p.format)}` : ''}`;
    }
    default: return entry.action.replace(/_/g, ' ');
  }
}

function dayLabel(key: string, todayKey: string, sample: Date, tz: string): string {
  const diff = daysBetween(todayKey, key);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  const label = shortDate(sample, tz);
  return key.slice(0, 4) === todayKey.slice(0, 4) ? label : `${label} ${key.slice(0, 4)}`;
}

function DayGroup({ label, entries, tz, userId }: { label: string; entries: AuditRow[]; tz: string; userId: string | null }) {
  const id = useId();
  return (
    <section className="activity-day" aria-labelledby={id}>
      <h3 id={id} className="activity-day-title">{label}</h3>
      <Card>
        <ul className="activity-rows">
          {entries.map((entry) => {
            const title = quotedTitle(entry);
            return (
              <li key={entry.id} className="activity-row">
                <span className="activity-dot" aria-hidden="true" />
                <span className="activity-text">{entry.action !== 'object_purged' && <><strong>{entry.actor_id && entry.actor_id !== userId ? 'A collaborator' : 'You'}</strong>{' '}</>}{sentence(entry)}</span>
                {entry.entity_type === 'knowledge_object' && entry.entity_id
                  && entry.action !== 'object_delete_permanent' && entry.action !== 'object_purged' && (
                  <Link className="settings-link" to={`/objects/${entry.entity_id}`} aria-label={title ? `View ${title}` : 'View object'}>View</Link>
                )}
                <time className="activity-time" dateTime={entry.created_at}>{timeIn(new Date(entry.created_at), tz)}</time>
              </li>
            );
          })}
        </ul>
      </Card>
    </section>
  );
}

/** The audit log: key actions on your objects by day, filtered (server-side) by action and date. */
export default function ActivitySection() {
  const { user } = useAuth() as { user: { id: string; timezone?: string | null } | null };
  const tz = user?.timezone || browserTimeZone();
  const todayKey = dayKey(new Date(), tz);
  const [actionFilter, setActionFilter] = useState('');
  const [range, setRange] = useState<Range>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const presetDays = RANGE_DAYS[range];
  const dateFrom = range === 'custom' ? customFrom : presetDays ? daysBefore(todayKey, presetDays) : '';
  const dateTo = range === 'custom' ? customTo : '';
  const { rows: list, query } = useAuditLogs(user?.id ?? null, { action: actionFilter, dateFrom, dateTo });
  const loading = query.isPending;

  const groups: Array<{ key: string; label: string; entries: AuditRow[] }> = [];
  for (const entry of list) {
    const created = new Date(entry.created_at);
    const key = dayKey(created, tz);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, label: dayLabel(key, todayKey, created, tz), entries: [entry] });
  }

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.activity}</h2>
      <p className="settings-desc">Key actions on your knowledge objects. Times are in {tz}.</p>
      <div className="settings-filters">
        <Field label="Action" labelHidden>
          {(ids) => (
            <Select id={ids.id} value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
              <option value="">All actions</option>
              {AUDIT_ACTION_LIST.map((a) => (
                <option key={a} value={a}>{ACTION_LABELS[a] ?? a.replace(/_/g, ' ')}</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Date range" labelHidden>
          {(ids) => (
            <Select id={ids.id} value={range} onChange={(e) => setRange(e.target.value as Range)}>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="all">All</option>
              <option value="custom">Custom</option>
            </Select>
          )}
        </Field>
        {range === 'custom' && (
          <>
            <Field label="From">
              {(ids) => <Input id={ids.id} type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />}
            </Field>
            <Field label="To">
              {(ids) => <Input id={ids.id} type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />}
            </Field>
          </>
        )}
      </div>
      {loading ? (
        <div role="status" aria-live="polite">
          <SkeletonList lines={8} />
        </div>
      ) : query.error ? (
        <QueryError what="audit logs" error={query.error} onRetry={() => query.refetch()} />
      ) : list.length === 0 ? (
        <Card className="settings-card">
          <p className="settings-muted">No activity matches your filters.</p>
        </Card>
      ) : (
        <>
          {groups.map((g) => <DayGroup key={g.key} label={g.label} entries={g.entries} tz={tz} userId={user?.id ?? null} />)}
          <LoadMore query={query} />
        </>
      )}
    </div>
  );
}
