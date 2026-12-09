import Button from '../../components/ui/Button';
import AdaptiveDialog from '../../components/ui/AdaptiveDialog';
import Banner from '../../components/ui/Banner';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { useParams, Link } from 'react-router-dom';
import { PanelRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { touchObjectView } from '../../lib/objectView';
import { usePrefetchObject } from '../../data/usePrefetchObject';
import { useIsMobile } from '../../breakpoints';
import { formatObjectTypeLabel } from '../../constants';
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
import SidePanel, { PANELS, type PanelId } from './SidePanel';
import { useDetailsDrawer } from './useDetailsDrawer';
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
import { RunPromptPanel } from './AiPanel';
import Taxonomy from './Taxonomy';
import Attachments from './Attachments';
import Links, { type LinkSide } from './Links';
import History from './History';
import SharePanel from './SharePanel';
import ExportPanel from './ExportPanel';
import ObjectTopBar from './mobile/ObjectTopBar';
import ObjectToolbar from './mobile/ObjectToolbar';
import ObjectSheets from './mobile/ObjectSheets';
import MobileHeader from '../shell/MobileHeader';
import { OBJECTS } from '../shell/routeMeta';
import './ObjectPage.css';
import '../../components/ui/Page.css';

/** Empty space around the content: the editor area and the editor's own frame below its last block. */
const EMPTY_AREA = '.object-body, .blocknote-editor-wrapper, .bn-container';

/** The object page (`/objects/:id`). The route remounts it per id, so no state carries over. */
export default function ObjectPage() {
  const { id } = useParams();
  const { user } = useAuth() as { user: { id: string; email?: string; timezone?: string | null } | null };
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

  // Fields and the editor seed once per object and per reload (Take theirs, restore): the server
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
  // Share and the AI panel show their own errors, once each, where they happened.
  const [shareError, setShareError] = useState('');
  const [runError, setRunError] = useState('');
  const shares = useShares({ object, userId, setError: setShareError });
  const run = useRunPrompt({ object, userId, promptTemplates, setPromptRuns, setError: setRunError });
  const exportState = useObjectExport({ object, userId, objectDomains, objectTags, outgoingLinks, incomingLinks, setError });
  const [shareOpen, setShareOpen] = useState(false);
  const runPromptRef = useRef<HTMLButtonElement>(null);
  const aiHeadingRef = useRef<HTMLHeadingElement>(null);

  // The side panel: docked at 1280 px and up, a drawer below. Its tab lives in ?panel=.
  const { drawer, open: drawerOpen, setOpen: setDrawerOpen, openPanel } = useDetailsDrawer();
  // At ≤ 768 px the panel's tabs are sheets from a floating toolbar, and its actions sit in the top bar.
  const mobile = useIsMobile();
  // A tab can't show under the AI mode: close it first (asking when there is output to lose).
  // Closed for a tab (View their version, a chip), focus goes to that tab, not to Run prompt.
  const closeToTabRef = useRef(false);
  const selectPanel = (panel: PanelId) => {
    if (run.showRunPanel) {
      closeToTabRef.current = true;
      run.requestCloseRunPanel();
    }
    openPanel(panel);
  };
  // Opened again, or kept open at the discard question: closing goes back to Run prompt.
  useEffect(() => {
    if (run.showRunPanel && !run.confirmDiscard) closeToTabRef.current = false;
  }, [run.showRunPanel, run.confirmDiscard]);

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

  // No shell chrome on this route at ≤ 768 px: until the top bar shows, the back pill stands in.
  const back = mobile ? <MobileHeader back={OBJECTS} /> : null;
  if (loading) return <div className="object-editor">{back}<p className="ui-visually-hidden" role="status" aria-live="polite">Loading…</p><SkeletonDetail /></div>;
  if (error && !object) return <div className="object-editor object-load-error"><p role="alert">{error}</p><Link to="/">Back to Home</Link></div>;
  if (!object) return back && <div className="object-editor">{back}</div>;

  const availableDomains = allDomains.filter((d) => !objectDomains.some((od) => od.id === d.id));
  const availableTags = allTags.filter((t) => !objectTags.some((ot) => ot.id === t.id));

  // Until the row exists, actions on it (pin, delete, tags, links, versions...) would fail or wait
  // forever on the save queue. The editor stays usable: its edits wait for the insert.
  const creating = create.status !== 'none';

  const taxonomyRows = (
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
  );
  const linksBody = (side?: LinkSide) => (
    <Links
      side={side}
      isOwner={isOwner}
      // Anyone who can edit; useLinks offers only the user's own objects (B13).
      search={canEdit ? <LinkSearch links={links} outgoingLinks={outgoingLinks} /> : null}
      canLink={isOwner}
      outgoing={outgoingLinks}
      incoming={incomingLinks}
      suggested={suggestedLinkedObjects}
      error={panelErrors.links}
      onRetry={() => retryPanel('links')}
      links={links}
      prefetch={prefetch}
    />
  );
  const bodies: Record<PanelId, ReactNode> = {
    connections: linksBody(),
    properties: canEdit && queue && initial ? (
      // Uncontrolled: it reads its values once. The drawer mounts it on each open,
      // so there it starts from the latest row and unsent edits, not the first seed.
      <Properties
        key={`props:${seedKey}`}
        object={object}
        initial={drawer ? { ...object, ...queue.pending() } : initial}
        isOwner={isOwner}
        onChange={change}
        taxonomy={taxonomyRows}
        profileTimeZone={user?.timezone}
      />
    ) : <dl className="object-props">{taxonomyRows}</dl>,
    files: <Attachments isOwner={isOwner} files={attachedFiles} error={panelErrors.files} onRetry={() => retryPanel('files')} attachments={attachments} />,
    history: (
      <History
        isOwner={isOwner}
        canEdit={canEdit}
        userId={userId}
        versions={versions}
        versionsError={panelErrors.versions}
        onRetryVersions={() => retryPanel('versions')}
        promptRuns={promptRuns}
        promptTemplates={promptTemplates}
        runsError={panelErrors.runs ?? panelErrors.prompts}
        onRetryRuns={() => retryPanel(panelErrors.runs ? 'runs' : 'prompts')}
        restoreVersion={actions.restoreVersion}
        restoringVersion={actions.restoringVersion}
        saveVersion={actions.saveVersion}
        savingVersion={actions.savingVersion}
      />
    ),
  };

  const openShare = () => { setShareError(''); setShareOpen(true); void shares.load(); };
  // Already open: don't start over (that would drop the output), just go to it.
  const runPrompt = () => (run.showRunPanel ? aiHeadingRef.current?.focus() : run.openRunPanel());
  const runPanel = run.showRunPanel ? (
    <RunPromptPanel
      object={object}
      run={run}
      promptTemplates={promptTemplates}
      error={runError}
      // No Run prompt (a shared editor), or closed for a tab: the panel falls back to the selected tab.
      returnFocus={() => (closeToTabRef.current ? null : runPromptRef.current)}
      headingRef={aiHeadingRef}
    />
  ) : undefined;

  const panel = (
    <div inert={creating}>
      <SidePanel
        actions={(
          <HeaderActions
            object={object}
            isOwner={isOwner}
            actions={actions}
            onShare={openShare}
            onRunPrompt={runPrompt}
            runPromptRef={runPromptRef}
            onExport={(format) => { void exportState.run({ format }); }}
            onMoreExport={() => exportState.setShow(true)}
            onOpenPanel={selectPanel}
          />
        )}
        tabs={PANELS.map((p) => ({ ...p, panel: bodies[p.id] }))}
        mode={runPanel}
      />
    </div>
  );

  const status = <SaveIndicator state={save.state} create={create.status} readOnly={!canEdit} ready={save.ready} />;
  const chips = <MetaChips object={object} domains={objectDomains} tags={objectTags} onAdd={selectPanel} readOnly={!canEdit} />;

  return (
    <div className="object-page">
      <div className="object-editor" role="presentation" onClick={canEdit ? onMainClick : undefined}>
        {mobile ? (
          <>
            <ObjectTopBar object={object} isOwner={isOwner} actions={actions} status={status} onOpenPanel={selectPanel} disabled={creating} />
            <Header object={object} eyebrow={[formatObjectTypeLabel(object.type), objectDomains[0]?.name].filter(Boolean).join(' · ')} />
          </>
        ) : (
          <Header
            object={object}
            status={status}
            details={drawer ? (
              <Button aria-haspopup="dialog" onClick={() => setDrawerOpen(true)}>
                <PanelRight size={16} aria-hidden="true" />
                Details
              </Button>
            ) : null}
          />
        )}
        {error && <div className="ui-page-error" role="alert">{error}</div>}
        {create.status === 'failed' && (
          // The editor stays usable: its edits wait in the save queue until the object exists.
          <Banner tone="warning" className="conflict-bar" action={<Button variant="primary" size="sm" onClick={create.retry}>Retry</Button>}>
            Couldn&apos;t create this object: {getErrorMessage(create.error)}
          </Banner>
        )}
        {canEdit && queue && save.state.status === 'conflict' && <ConflictBar queue={queue} onViewHistory={() => selectPanel('history')} />}
        {canEdit && (save.restored || legacy) && (
          <p className="object-restored-notice" role="status">Restored unsaved changes</p>
        )}

        {!canEdit ? (
          <ReadOnlyBody object={object} chips={chips} />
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

      {mobile ? (
        <>
          {/* Until the row exists the sheets stay shut, as the side panel stays inert. */}
          <ObjectSheets
            open={drawerOpen && !creating}
            onClose={() => setDrawerOpen(false)}
            links={linksBody}
            details={bodies.properties}
            history={bodies.history}
            files={bodies.files}
            exportState={exportState}
            ai={runPanel}
            aiOpen={run.showRunPanel && !creating}
            onCloseAi={run.requestCloseRunPanel}
            aiHeadingRef={aiHeadingRef}
          />
          <div inert={creating}>
            <ObjectToolbar
              linkCount={outgoingLinks.length + incomingLinks.length}
              onLinks={() => selectPanel('connections')}
              onAi={isOwner ? runPrompt : undefined}
              aiRef={runPromptRef}
              onShare={isOwner ? openShare : undefined}
              onDetails={() => selectPanel('properties')}
              held={drawerOpen || run.showRunPanel || shareOpen}
            />
          </div>
        </>
      ) : drawer ? (
        // The AI mode opens the drawer (Ctrl+Shift+R, ?runPrompt=); closing the drawer closes it,
        // asking first when there is output to lose. 769–1279 px only: phones have ObjectSheets.
        <AdaptiveDialog
          open={drawerOpen || run.showRunPanel}
          onClose={() => { setDrawerOpen(false); if (run.showRunPanel) run.requestCloseRunPanel(); }}
          title="Details"
          // Opened for the AI mode, the drawer starts on its heading.
          initialFocusRef={run.showRunPanel ? aiHeadingRef : undefined}
          variant="drawer"
          detent="large"
          className="object-drawer"
        >
          {panel}
        </AdaptiveDialog>
      ) : (
        <aside className="object-side" aria-label="Details">{panel}</aside>
      )}

      <ExportPanel exportState={exportState} />
      {isOwner && (
        <SharePanel
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          shares={shares}
          title={object.title.trim() || 'Untitled'}
          ownerEmail={user?.email}
          error={shareError}
        />
      )}
    </div>
  );
}
