import { useId } from 'react';
import { Mail, X } from 'lucide-react';
import AdaptiveDialog from '../../components/ui/AdaptiveDialog';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import Field from '../../components/ui/Field';
import IconButton from '../../components/ui/IconButton';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Switch from '../../components/ui/Switch';
import { formatRelativeTime } from '../../lib/relativeTime';
import type { useShares, ShareRole } from './hooks/useShares';

const ROLE_LABELS: Record<string, string> = { viewer: 'Can view', editor: 'Can edit' };
const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;
/** "sent just now", "sent 3d ago", "sent Nov 2". */
const sentAgo = (iso: string) => {
  const when = formatRelativeTime(iso);
  return `sent ${when === 'Just now' ? 'just now' : when}`;
};

type Props = {
  open: boolean;
  onClose: () => void;
  shares: ReturnType<typeof useShares>;
  /** The object's title, for the dialog's title. */
  title: string;
  ownerEmail?: string;
  error?: string;
};

/**
 * Share (board 15): invite by email with a role, the people with access (Remove), pending invites
 * (Cancel) and the public link, which is not built yet. Roles can't be changed after the invite.
 */
export default function SharePanel({ open, onClose, shares, title, ownerEmail, error }: Props) {
  const { shares: rows, email, setEmail, role, setRole, sharing, add, revoke } = shares;
  const peopleId = useId();
  const pendingId = useId();
  const people = rows.filter((s) => !s.pending);
  const pending = rows.filter((s) => s.pending);
  return (
    <AdaptiveDialog open={open} onClose={onClose} title={`Share "${title}"`} size="md" detent="large" className="share-dialog">
      <form onSubmit={add} className="share-invite">
        <Field label="Email" labelHidden>
          {(f) => <Input id={f.id} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" required />}
        </Field>
        <Field label="Role" labelHidden>
          {(f) => (
            <Select id={f.id} value={role} onChange={(e) => setRole(e.target.value as ShareRole)}>
              <option value="viewer">Can view</option>
              <option value="editor">Can edit</option>
            </Select>
          )}
        </Field>
        <Button type="submit" variant="primary" loading={sharing}>{sharing ? 'Sending…' : 'Send invite'}</Button>
      </form>
      {error && <p className="share-error" role="alert">{error}</p>}

      <h3 id={peopleId} className="share-heading">People with access</h3>
      <ul className="share-list" aria-labelledby={peopleId}>
        <li>
          <Avatar email={ownerEmail} />
          <span className="share-email">{ownerEmail ? `${ownerEmail} (you)` : 'You'}</span>
          <span className="share-role">Owner</span>
        </li>
        {people.map((s) => (
          <li key={s.id}>
            <Avatar email={s.shared_with_email} />
            <span className="share-email">{s.shared_with_email || '—'}</span>
            <span className="share-role">{roleLabel(s.role)}</span>
            <IconButton label={`Remove ${s.shared_with_email || 'this person'}`} icon={X} iconSize={16} onClick={() => revoke(s.id)} />
          </li>
        ))}
      </ul>

      {pending.length > 0 && (
        <>
          <h3 id={pendingId} className="share-heading">Pending invites</h3>
          <ul className="share-list" aria-labelledby={pendingId}>
            {pending.map((s) => (
              <li key={s.id} className="share-pending">
                <Mail size={16} aria-hidden="true" />
                <span className="share-email">
                  {s.shared_with_email} · {roleLabel(s.role)} · {sentAgo(s.created_at)}
                </span>
                <Button variant="ghost" size="sm" aria-label={`Cancel invite to ${s.shared_with_email}`} onClick={() => revoke(s.id)}>Cancel</Button>
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="share-public">
        <Switch label="Public link" checked={false} onChange={() => {}} disabled />
        <p className="share-note">Anyone with the link can read. Coming later.</p>
      </div>
    </AdaptiveDialog>
  );
}
