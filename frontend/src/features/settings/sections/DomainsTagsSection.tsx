import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import QueryError from '../../../components/QueryError';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Chip from '../../../components/ui/Chip';
import ConfirmDialog from '../../../components/ui/ConfirmDialog';
import Field from '../../../components/ui/Field';
import Input from '../../../components/ui/Input';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { useTaxonomy, upsertTaxonomyEntity, removeTaxonomyEntity, invalidateTaxonomy, type Entity } from '../../../data/taxonomy';
import { createDomain, createTag } from '../../../lib/entities';
import { getErrorMessage } from '../../../lib/errors';
import { supabase } from '../../../lib/supabase';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

type Kind = 'domains' | 'tags';
const NOUN: Record<Kind, string> = { domains: 'domain', tags: 'tag' };
const LABEL: Record<Kind, string> = { domains: 'Domain', tags: 'Tag' };
const LINK_TABLE: Record<Kind, string> = { domains: 'knowledge_object_domains', tags: 'knowledge_object_tags' };
const LINK_COLUMN: Record<Kind, string> = { domains: 'domain_id', tags: 'tag_id' };

interface NewNameFormProps {
  kind: Kind;
  existing: Entity[];
  onCreate: (name: string) => Promise<void>;
  onClose: () => void;
}

/**
 * The inline "+ New" field. Names ignore capitals, so a name already in the loaded list is refused
 * here, before any create call. Escape or Cancel closes it.
 */
function NewNameForm({ kind, existing, onCreate, onClose }: NewNameFormProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const noun = NOUN[kind];

  // The field opens because "+ New" was pressed, so typing goes straight into it.
  useEffect(() => { input.current?.focus(); }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    const taken = existing.find((x) => x.name.toLowerCase() === trimmed.toLowerCase());
    if (taken) {
      setError(`“${trimmed}” is already used by the ${noun} “${taken.name}”.`);
      return;
    }
    setSaving(true);
    try {
      await onCreate(trimmed);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, `Failed to add ${noun}`));
      setSaving(false);
    }
  }

  return (
    <form className="settings-new-name" onSubmit={submit}>
      <Field label={`New ${noun}`} labelHidden error={error}>
        {({ id, describedBy, invalid }) => (
          <Input ref={input} id={id} value={name} invalid={invalid} aria-describedby={describedBy} disabled={saving}
            placeholder={`New ${noun} name`} onChange={(e) => { setName(e.target.value); setError(''); }}
            onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }} />
        )}
      </Field>
      <Button type="submit" variant="primary" size="sm" loading={saving} disabled={!name.trim()}>Add</Button>
      <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
    </form>
  );
}

/** Board 29: a Domains card (rows with Delete) and a Tags card (filter, chips with Delete). */
export default function DomainsTagsSection() {
  const { user } = useAuth() as { user: { id: string } | null };
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const taxonomy = useTaxonomy(user?.id ?? null);
  const { domains, tags } = taxonomy;
  const [adding, setAdding] = useState<Kind | null>(null);
  const [tagFilter, setTagFilter] = useState('');
  const [confirm, setConfirm] = useState<{ kind: Kind; entity: Entity } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const newButtons = useRef<Record<Kind, HTMLButtonElement | null>>({ domains: null, tags: null });

  /** Closing the inline field puts focus back on its "+ New". */
  function closeNew(kind: Kind) {
    setAdding(null);
    newButtons.current[kind]?.focus();
  }

  const newButton = (kind: Kind) => (
    <Button ref={(el) => { newButtons.current[kind] = el; }} variant="ghost" size="sm" aria-label={`New ${NOUN[kind]}`}
      aria-expanded={adding === kind} onClick={() => setAdding(kind)}>
      <Plus size={14} aria-hidden="true" /> New
    </Button>
  );

  async function create(kind: Kind, name: string) {
    const entity = await (kind === 'domains' ? createDomain(name) : createTag(name));
    const list = kind === 'domains' ? domains : tags;
    // The list can be stale: the server is idempotent on the name and may return an existing row.
    if (list.some((x) => x.id === entity.id)) addToast('info', `${LABEL[kind]} "${entity.name}" already exists`);
    else upsertTaxonomyEntity(kind, entity, queryClient);
  }

  async function remove() {
    if (!user || !confirm) return;
    const { kind, entity } = confirm;
    setError('');
    setDeleting(true);
    try {
      const { error: linkErr } = await supabase.from(LINK_TABLE[kind]).delete().eq(LINK_COLUMN[kind], entity.id);
      if (linkErr) throw linkErr;
      const { error: err } = await supabase.from(kind).delete().eq('id', entity.id).eq('user_id', user.id);
      if (err) throw err;
      removeTaxonomyEntity(kind, entity.id, queryClient);
      await invalidateTaxonomy(queryClient);
    } catch (err) {
      setError(getErrorMessage(err, `Failed to delete ${NOUN[kind]}`));
    } finally {
      setDeleting(false);
      setConfirm(null);
    }
  }

  const filter = tagFilter.trim().toLowerCase();
  const shownTags = filter ? tags.filter((t) => t.name.toLowerCase().includes(filter)) : tags;

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS['domains-tags']}</h2>
      <p className="settings-desc">Domains are broad areas. Tags are free labels. Names ignore capitals: “Work” and “work” are the same.</p>
      {error && <div className="ui-page-error" role="alert">{error}</div>}
      {taxonomy.error && <QueryError what="domains and tags" error={taxonomy.error} onRetry={taxonomy.refetch} />}

      <div className="settings-columns">
        <Card as="section" title="Domains" className="settings-card" actions={newButton('domains')}>
          {adding === 'domains' && (
            <NewNameForm kind="domains" existing={domains} onCreate={(n) => create('domains', n)} onClose={() => closeNew('domains')} />
          )}
          <ul className="settings-rows">
            {domains.map((d) => (
              <li key={d.id}>
                <span className="settings-row-name">{d.name}</span>
                <Button variant="ghost" size="sm" aria-label={`Delete domain ${d.name}`} onClick={() => setConfirm({ kind: 'domains', entity: d })}>
                  Delete
                </Button>
              </li>
            ))}
            {domains.length === 0 && <li className="settings-muted">No domains yet.</li>}
          </ul>
        </Card>

        <Card as="section" title="Tags" className="settings-card" actions={newButton('tags')}>
          {adding === 'tags' && (
            <NewNameForm kind="tags" existing={tags} onCreate={(n) => create('tags', n)} onClose={() => closeNew('tags')} />
          )}
          <Input type="search" aria-label="Filter tags" placeholder={`Filter ${tags.length} tags`} value={tagFilter}
            onChange={(e) => setTagFilter(e.target.value)} />
          <ul className="settings-chips">
            {shownTags.map((t) => (
              <li key={t.id}>
                <Chip onRemove={() => setConfirm({ kind: 'tags', entity: t })} removeLabel={`Delete tag ${t.name}`}>{`#${t.name}`}</Chip>
              </li>
            ))}
          </ul>
          {tags.length === 0 && <p className="settings-muted">No tags yet.</p>}
          {tags.length > 0 && shownTags.length === 0 && <p className="settings-muted">No tags match “{tagFilter.trim()}”.</p>}
        </Card>
      </div>

      <ConfirmDialog
        open={!!confirm}
        danger
        busy={deleting}
        title={confirm?.kind === 'tags' ? `Delete tag “${confirm.entity.name}”?` : `Delete “${confirm?.entity.name ?? ''}”?`}
        message={confirm?.kind === 'tags'
          ? 'It comes off every object that has it. The objects stay in your library.'
          : 'Objects in this domain will have no domain. They stay in your library.'}
        confirmLabel={confirm?.kind === 'tags' ? 'Delete tag' : 'Delete domain'}
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
