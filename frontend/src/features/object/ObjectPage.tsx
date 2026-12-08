import Button from '../../components/ui/Button';
import AdaptiveDialog from '../../components/ui/AdaptiveDialog';
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { useMediaQuery } from '@mantine/hooks';
import { PanelRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { touchObjectView } from '../../lib/objectView';
import { usePrefetchObject } from '../../data/usePrefetchObject';
import { SkeletonDetail } from '../../components/Skeleton';
import { useObjectPage } from './useObjectPage';
import { useObjectActions } from './hooks/useObjectActions';
import { useTaxonomyActions } from './hooks/useTaxonomyActions';
import { useLinks } from './hooks/useLinks';
import { useAttachments } from './hooks/useAttachments';
import { useShares } from './hooks/useShares';
import { useRunPrompt } from './hooks/useRunPrompt';
import { useObjectExport } from './hooks/useObjectExport';
import Header, { HeaderActions } from './Header';
import LinkSearch from './LinkSearch';
import MetaChips from './MetaChips';
import SidePanel from './SidePanel';
import ReadOnlyBody from './ReadOnlyBody';
import Editor, { type EditorHandle } from './Editor';
import InPlaceFields from './InPlaceFields';
import Properties from './Properties';
import SaveIndicator from './SaveIndicator';
import ConflictBar from './ConflictBar';
import { useSaveQueue } from './save/useSaveQueue';
import type { SaveFields } from './save/saveQueue';
import { adoptLegacyDraft } from './legacyDraft';
import { useCreateState } from '../../data/createObject';
import { getErrorMessage } from '../../lib/errors';
import type { ObjectRow } from './types';
import { SynthesizeCta, RunPromptPanel } from './AiPanel';
import Taxonomy from './Taxonomy';
import Attachments from './Attachments';
import Links from './Links';
import History from './History';
import SharePanel from './SharePanel';
import ExportPanel from './ExportPanel';
import './ObjectPage.css';
import '../../components/ui/Page.css';

/** Empty space around the content: the editor area and the editor's own frame below its last block. */
const EMPTY_AREA = '.object-body, .blocknote-editor-wrapper, .bn-container';

/** Below this width the side panel is a drawer, opened by "Details". */
const DRAWER_QUERY = '(max-width: 1279px)';

/** The object page (`/objects/:id`). The route remounts it per id, so no state carries over. */
export default function ObjectPage() {
  const { id } = useParams();
  const { user } = useAuth() as { user: { id: string } | null };
  const userId = user?.id ?? undefined;
  const page = useObjectPage({ id, userId });
  const {
    object, loading, error, setError, versions, objectDomains,
    objectTags, allDomains, allTags, outgoingLinks, incomingLinks,
    otherObjects, attachedFiles, promptTemplates, promptRuns, setPromptRuns, suggestedTags,
    suggestedLinkedObjects, myShare, panelErrors, retryPanel,
  } = page;
  const prefetch = usePrefetchObject();
  const create = useCreateState(id);
  const isOwner = !!object && object.user_id === userId;
  const canEdit = isOwner || myShare?.role === 'editor';

  // A pre-2b edit draft (sessionStorage) is read once, removed, and moved into the save queue.
  const [legacy] = useState(() => (id ? adoptLegacyDraft(id) : null));
  const save = useSaveQueue({
    objectId: canEdit ? object?.id : undefined,
    userId,
    isOwner,
    baseRevision: object ? (legacy?.baseRevision ?? object.revision) : undefined,
  });
  const { queue } = save;
  const adoptedRef = useRef(false);
  useEffect(() => {
    if (!queue || !legacy || adoptedRef.current) return;
    adoptedRef.current = true;
    // A local copy in IndexedDB is newer than any old-form draft.
    if (!save.restored) queue.change(legacy.fields);
  }, [queue, legacy, save.restored]);

  // Opened from a cached copy: when the fresh row is newer and nothing is typed yet, re-seed.
  const serverRevision = object?.revision;
  useEffect(() => {
    if (queue && serverRevision !== undefined) queue.adoptServerRevision(serverRevision);
  }, [queue, serverRevision]);

  // Fields and the editor seed once per object and per reload (Load theirs, restore): the server
  // row with any unsent edits on top. Background refetches never replace what is being typed.
  const seedKey = `${id}:${save.seed}`;
  const [seeded, setSeeded] = useState<{ key: string; value: ObjectRow } | null>(null);
  if (object && queue && seeded?.key !== seedKey) {
    const legacyFields = !save.restored && legacy && save.seed === 0 ? legacy.fields : {};
    setSeeded({ key: seedKey, value: { ...object, ...legacyFields, ...queue.pending() } as ObjectRow });
  }
  const initial = seeded?.key === seedKey ? seeded.value : null;
  const change = useCallback((fields: SaveFields) => { queue?.change(fields); }, [queue]);

  // A click on the empty area around the content puts the cursor at the end of it.
  const editorRef = useRef<EditorHandle>(null);
  const onMainClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target === e.currentTarget || target.matches(EMPTY_AREA)) editorRef.current?.focusEnd();
  };

  const actions = useObjectActions({ object, userId, objectDomains, objectTags, queue, setError });
  const taxonomy = useTaxonomyActions({ object, allDomains, allTags, setError });
  const links = useLinks({ object, userId, otherObjects, setError });
  const attachments = useAttachments({ object, userId, setError });
  const shares = useShares({ object, userId, setError });
  const run = useRunPrompt({ object, userId, promptTemplates, setPromptRuns, setError });
  const exportState = useObjectExport({ object, userId, objectDomains, objectTags, outgoingLinks, incomingLinks, setError });
  const [showSharePanel, setShowSharePanel] = useState(false);

  // The side panel: docked at 1280 px and up, a drawer below. Its tab lives in ?panel=.
  const drawer = useMediaQuery(DRAWER_QUERY, false, { getInitialValueInEffect: false });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [, setSearchParams] = useSearchParams();
  const openPanel = useCallback((panel: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('panel', panel);
      return next;
    }, { replace: true });
    if (drawer) setDrawerOpen(true);
  }, [drawer, setSearchParams]);

  const objectId = object?.id;
  const ownerId = object?.user_id;
  useEffect(() => {
    if (!objectId || !userId || ownerId !== userId) return;
    touchObjectView(objectId);
  }, [objectId, ownerId, userId]);

  // Owner perf check (hand-off): measure from open to first visible content per object id.
  const visibleMarkedRef = useRef<string | null>(null);
  useEffect(() => {
    if (!objectId || visibleMarkedRef.current === objectId) return;
    visibleMarkedRef.current = objectId;
    performance.mark('pks:object-visible');
  }, [objectId]);

  if (loading) return <div className="object-editor"><p className="sr-only" role="status" aria-live="polite">Loading…</p><SkeletonDetail /></div>;
  if (error && !object) return <div className="object-editor object-load-error"><p role="alert">{error}</p><Link to="/">Back to Dashboard</Link></div>;
  if (!object) return null;

  const availableDomains = allDomains.filter((d) => !objectDomains.some((od) => od.id === d.id));
  const availableTags = allTags.filter((t) => !objectTags.some((ot) => ot.id === t.id));
  const availableToLink = otherObjects.filter((o) => !outgoingLinks.some((l) => l.to_object_id === o.id));
  const historyProps = {
    isOwner, versions, versionsError: panelErrors.versions, onRetryVersions: () => retryPanel('versions'),
    promptRuns, promptTemplates, runsError: panelErrors.runs ?? panelErrors.prompts,
    onRetryRuns: () => retryPanel(panelErrors.runs ? 'runs' : 'prompts'),
    restoreVersion: actions.restoreVersion, restoringVersion: actions.restoringVersion,
  };

  // Until the row exists, actions on it (pin, delete, tags, links, versions...) would fail or wait
  // forever on the save queue. The editor stays usable: its edits wait for the insert.
  const creating = create.status !== 'none';

  // Export and Share open in the editor column: leave the drawer so they can be seen.
  const fromDrawer = (fn: () => void) => () => { fn(); setDrawerOpen(false); };
  const panel = (
    <div inert={creating}>
      <SidePanel
        actions={(
          <HeaderActions
            object={object}
            isOwner={isOwner}
            canEdit={canEdit}
            actions={actions}
            onToggleExport={fromDrawer(() => exportState.setShow((v) => !v))}
            onToggleShare={fromDrawer(() => { setShowSharePanel((v) => !v); if (!showSharePanel) shares.load(); })}
          />
        )}
        tabs={[
          {
            id: 'connections',
            label: 'Connections',
            panel: (
              <>
                {/* Anyone who can edit; useLinks offers only the user's own objects (B13). */}
                {canEdit && <LinkSearch links={links} outgoingLinks={outgoingLinks} prefetch={prefetch} />}
                <Links
                  isOwner={isOwner}
                  canLink={isOwner}
                  outgoing={outgoingLinks}
                  incoming={incomingLinks}
                  availableToLink={availableToLink}
                  suggested={suggestedLinkedObjects}
                  error={panelErrors.links}
                  onRetry={() => retryPanel('links')}
                  links={links}
                  prefetch={prefetch}
                />
              </>
            ),
          },
          {
            id: 'properties',
            label: 'Properties',
            panel: (
              <>
                {canEdit && queue && initial && (
                  // Uncontrolled: it reads its values once. The drawer mounts it on each open,
                  // so there it starts from the latest row and unsent edits, not the first seed.
                  <Properties key={`props:${seedKey}`} object={object} initial={drawer ? { ...object, ...queue.pending() } : initial} isOwner={isOwner} onChange={change} />
                )}
                <Taxonomy
                  isOwner={isOwner}
                  objectDomains={objectDomains}
                  objectTags={objectTags}
                  availableDomains={availableDomains}
                  availableTags={availableTags}
                  suggestedTags={suggestedTags}
                  panelErrors={panelErrors}
                  retryPanel={retryPanel}
                  actions={taxonomy}
                />
              </>
            ),
          },
          {
            id: 'files',
            label: 'Files',
            panel: <Attachments isOwner={isOwner} files={attachedFiles} error={panelErrors.files} onRetry={() => retryPanel('files')} attachments={attachments} />,
          },
          {
            id: 'history',
            label: 'History',
            panel: (
              <>
                <History variant="owner" {...historyProps} />
                <History variant="readonly" {...historyProps} />
              </>
            ),
          },
        ]}
      />
    </div>
  );

  const chips = <MetaChips object={object} domains={objectDomains} tags={objectTags} onAdd={openPanel} readOnly={!canEdit} />;

  return (
    <div className="object-page">
      <div className="object-editor" role="presentation" onClick={canEdit ? onMainClick : undefined}>
        <Header
          object={object}
          status={<SaveIndicator state={save.state} create={create.status} readOnly={!canEdit} />}
          details={drawer ? (
            <Button aria-haspopup="dialog" onClick={() => setDrawerOpen(true)}>
              <PanelRight size={16} aria-hidden="true" />
              Details
            </Button>
          ) : null}
        />
        {error && <div className="ui-page-error" role="alert">{error}</div>}
        {create.status === 'failed' && (
          // The editor stays usable: its edits wait in the save queue until the object exists.
          <div className="conflict-bar" role="alert">
            <p className="conflict-bar-text">Couldn&apos;t create this object: {getErrorMessage(create.error)}</p>
            <div className="conflict-bar-actions">
              <Button variant="primary" size="sm" onClick={create.retry}>Retry</Button>
            </div>
          </div>
        )}
        {canEdit && queue && save.state.status === 'conflict' && <ConflictBar queue={queue} />}
        {canEdit && (save.restored || legacy) && (
          <p className="object-restored-notice" role="status">Restored unsaved changes</p>
        )}
        {showSharePanel && isOwner && <SharePanel shares={shares} onClose={() => setShowSharePanel(false)} />}
        {exportState.show && <ExportPanel exportState={exportState} />}

        {!canEdit ? (
          <ReadOnlyBody object={object} chips={chips} synthesize={isOwner ? <SynthesizeCta run={run} /> : null} />
        ) : initial ? (
          <>
            <InPlaceFields
              key={`fields:${seedKey}`}
              object={object}
              initial={initial}
              editable
              onChange={change}
              autoFocusTitle={object.title === '' && !object.content && !object.content_json?.length}
            />
            {chips}
            {isOwner && <SynthesizeCta run={run} />}
            <div className="object-body">
              <Editor
                key={`editor:${seedKey}`}
                ref={editorRef}
                initialJson={initial.content_json}
                initialMarkdown={initial.content ?? ''}
                onChange={change}
              />
            </div>
          </>
        ) : null}
      </div>

      {drawer ? (
        <AdaptiveDialog
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title="Details"
          variant="drawer"
          detent="large"
          className="object-drawer"
        >
          {panel}
        </AdaptiveDialog>
      ) : (
        <aside className="object-side" aria-label="Details">{panel}</aside>
      )}

      {run.showRunPanel && <RunPromptPanel object={object} run={run} promptTemplates={promptTemplates} error={error} />}
    </div>
  );
}
