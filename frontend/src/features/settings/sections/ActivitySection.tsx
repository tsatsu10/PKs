import { useState } from 'react';
import { Link } from 'react-router-dom';
import LoadMore from '../../../components/LoadMore';
import QueryError from '../../../components/QueryError';
import { SkeletonList } from '../../../components/Skeleton';
import Card from '../../../components/ui/Card';
import { useAuth } from '../../../context/AuthContext';
import { AUDIT_ACTION_LIST } from '../../../constants';
import { useAuditLogs } from '../../../data/auditLogs';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';
import '../../../components/ui/Input.css';
import '../../../components/ui/Field.css';

type AuditPayload = { title?: unknown; format?: unknown };

function formatAction(action: string) {
  return action.replace(/_/g, ' ');
}

/** The audit log: key actions on your objects, filtered by action and date. */
export default function ActivitySection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const [actionFilter, setActionFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const { rows: list, query } = useAuditLogs(user?.id ?? null, { action: actionFilter, dateFrom, dateTo });
  const loading = query.isPending;

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.activity}</h2>
      <p className="settings-desc">History of key actions on your knowledge objects.</p>
      <div className="settings-filters">
        <label className="ui-field">
          Action
          <select className="ui-select" value={actionFilter} onChange={(e) => setActionFilter(e.target.value)}>
            <option value="">All</option>
            {AUDIT_ACTION_LIST.map((a) => (
              <option key={a} value={a}>{formatAction(a)}</option>
            ))}
          </select>
        </label>
        <label className="ui-field">
          From
          <input className="ui-input" type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
        </label>
        <label className="ui-field">
          To
          <input className="ui-input" type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
        </label>
      </div>
      {loading ? (
        <div role="status" aria-live="polite">
          <SkeletonList lines={8} />
        </div>
      ) : query.error ? (
        <QueryError what="audit logs" error={query.error} onRetry={() => query.refetch()} />
      ) : list.length === 0 ? (
        <Card className="settings-card">
          <p className="settings-muted">No audit entries match your filters.</p>
          <Link to="/">Back to Dashboard</Link>
        </Card>
      ) : (
        <Card className="settings-card">
          <ul className="settings-list">
            {list.map((entry) => {
              const payload = entry.payload && typeof entry.payload === 'object' ? (entry.payload as AuditPayload) : null;
              const title = payload?.title ? String(payload.title) : '';
              return (
                <li key={entry.id} className="audit-item">
                  <span className="audit-action">{formatAction(entry.action)}</span>
                  <span className="audit-entity">{entry.entity_type}{entry.entity_id ? ` ${entry.entity_id.slice(0, 8)}…` : ''}</span>
                  {payload && Object.keys(payload).length > 0 && (
                    <span className="audit-payload">
                      {title && `"${title.slice(0, 40)}${title.length > 40 ? '…' : ''}"`}
                      {payload.format ? ` · ${String(payload.format)}` : null}
                    </span>
                  )}
                  <span className="audit-time">{new Date(entry.created_at).toLocaleString()}</span>
                  {entry.entity_type === 'knowledge_object' && entry.entity_id && (
                    <Link to={`/objects/${entry.entity_id}`}>View</Link>
                  )}
                </li>
              );
            })}
          </ul>
          <LoadMore query={query} />
        </Card>
      )}
    </div>
  );
}
