import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, X } from 'lucide-react';
import Badge from '../../components/ui/Badge';
import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import Checkbox from '../../components/ui/Checkbox';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Field from '../../components/ui/Field';
import IconButton from '../../components/ui/IconButton';
import SegmentedControl from '../../components/ui/SegmentedControl';
import Select from '../../components/ui/Select';
import { Textarea } from '../../components/ui/Input';
import { AI_PROVIDERS, aiProviderLabel } from '../../constants';
import { resolveRunSelection, modelsForProvider, modelForProvider, serverSelection, isServerSelection } from '../../lib/aiProviders';
import type { useRunPrompt } from './hooks/useRunPrompt';
import type { ObjectRow, PromptTemplate } from './types';

type Run = ReturnType<typeof useRunPrompt>;

const SOURCES = [{ value: 'bank', label: 'Prompt Bank' }, { value: 'custom', label: 'Custom prompt' }];

/**
 * The Prompt Bank template select, with "Edit before running" once one is picked. (It also stands
 * in for the read view's old Synthesize strip, which picked a template and opened this panel.)
 */
function TemplatePicker({ run, promptTemplates }: { run: Run; promptTemplates: PromptTemplate[] }) {
  const { runTemplateId, setRunTemplateId, runPromptEditFromBank, setRunPromptEditFromBank, setRunPromptText, applicableTemplates } = run;
  return (
    <div className="object-ai-row">
      <Field label="Template">
        {(ids) => (
          <Select id={ids.id} value={runTemplateId} onChange={(e) => setRunTemplateId(e.target.value)}>
            <option value="">Select a prompt</option>
            {applicableTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        )}
      </Field>
      {runTemplateId && (
        <Checkbox
          label="Edit before running"
          checked={runPromptEditFromBank}
          onChange={(checked) => {
            setRunPromptEditFromBank(checked);
            const t = promptTemplates.find((x) => x.id === runTemplateId);
            if (t?.prompt_text != null) setRunPromptText(t.prompt_text);
          }}
        />
      )}
    </div>
  );
}

type PanelProps = {
  object: ObjectRow;
  run: Run;
  promptTemplates: PromptTemplate[];
  error: string;
  /**
   * Where focus goes when the panel closes, asked then: "Run prompt". Given nothing (a shared editor
   * has no Run prompt; Ctrl+Shift+R opened it), focus goes to the side panel's selected tab.
   */
  returnFocus?: () => HTMLElement | null | undefined;
  /** The "Run a prompt" heading, for the page to focus (the drawer's initial focus, Run prompt again). */
  headingRef?: RefObject<HTMLHeadingElement | null>;
};

/**
 * The side panel's AI mode (board 14): source, template, prompt, provider and model, Run, then the
 * output in an AI-written card. Nothing streams: the run returns one answer.
 */
export function RunPromptPanel({ object, run, promptTemplates, error, returnFocus, headingRef: givenHeadingRef }: PanelProps) {
  const {
    runPromptSource, setRunPromptSource, runTemplateId, setRunTemplateId, runPromptText, setRunPromptText,
    runPromptEditFromBank, setRunPromptEditFromBank, aiProviders, runAiProviderId, setRunAiProviderId,
    runAiModel, setRunAiModel, runContextOpen, setRunContextOpen, generatingAI,
    runOutput, setRunOutput, savingRun, onGenerateWithAI, onSaveRun, onSaveOutputAsObject,
    requestCloseRunPanel, confirmDiscard, discardAndClose, keepEditing, notices,
  } = run;
  const headingId = useId();
  const ownHeadingRef = useRef<HTMLHeadingElement>(null);
  const headingRef = givenHeadingRef ?? ownHeadingRef;
  // Once a run has answered, the output stays, even emptied, so it can be retyped.
  const [hasOutput, setHasOutput] = useState(false);
  if (runOutput !== '' && !hasOutput) setHasOutput(true);
  const sectionRef = useRef<HTMLElement>(null);
  const closeRef = useRef(requestCloseRunPanel);
  const returnFocusRef = useRef(returnFocus);
  const { provider } = resolveRunSelection(runAiProviderId, aiProviders);
  const usingServerKey = isServerSelection(runAiProviderId);
  const allowedModels = modelsForProvider(provider, usingServerKey) as Array<{ id: string; label: string }>;
  const effectiveModel = modelForProvider(provider, runAiModel, usingServerKey) as string;

  useEffect(() => {
    if (effectiveModel && effectiveModel !== runAiModel) setRunAiModel(effectiveModel);
  }, [effectiveModel, runAiModel, setRunAiModel]);

  // Focus moves in on open and back to "Run prompt" (or the selected tab) on close. The heading is
  // still connected after StrictMode's test unmount, so that one doesn't move focus. A layout
  // effect, so a confirm dialog opening with the panel still takes focus after it. The target is
  // asked for when the panel closes (not when it opened): the action row may have re-rendered it.
  useEffect(() => { returnFocusRef.current = returnFocus; });
  useLayoutEffect(() => {
    const heading = headingRef.current;
    // The side panel this mode stands in: its tabs are back once it closes.
    const sidePanel = sectionRef.current?.closest<HTMLElement>('.object-side-panel');
    heading?.focus();
    return () => {
      queueMicrotask(() => {
        if (heading?.isConnected) return;
        const target = returnFocusRef.current?.();
        if (target?.isConnected) target.focus();
        // Gone with a closing drawer, the drawer gives focus back itself.
        else if (sidePanel?.isConnected) sidePanel.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
      });
    };
  }, [headingRef]);

  // Escape from inside the panel closes it (in the drawer too, which stays open). A DOM listener:
  // keys from the confirm dialog, a portal, don't reach it, so they answer the dialog only.
  useEffect(() => { closeRef.current = requestCloseRunPanel; });
  useEffect(() => {
    const section = sectionRef.current;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      closeRef.current();
    };
    section?.addEventListener('keydown', onKeyDown);
    return () => section?.removeEventListener('keydown', onKeyDown);
  }, []);

  const chooseSource = (source: string) => {
    setRunPromptSource(source);
    if (source === 'custom') {
      setRunTemplateId('');
      setRunPromptText('');
    } else if (runTemplateId) {
      const t = promptTemplates.find((x) => x.id === runTemplateId);
      if (t?.prompt_text != null) setRunPromptText(t.prompt_text);
    }
    setRunPromptEditFromBank(false);
  };

  const handleProviderChange = (selection: string) => {
    const next = selection === '' ? null : selection;
    setRunAiProviderId(next);
    const nextProvider = resolveRunSelection(next, aiProviders).provider;
    setRunAiModel(modelForProvider(nextProvider, runAiModel, isServerSelection(next)));
  };

  const objectTitle = object?.title?.trim() || 'Untitled';
  return (
    <section ref={sectionRef} className="object-ai" aria-labelledby={headingId}>
      <div className="object-panel-head object-ai-head">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="object-panel-title">
          <Sparkles size={16} aria-hidden="true" />
          Run a prompt
        </h2>
        <IconButton label="Close Run a prompt" icon={X} iconSize={16} onClick={requestCloseRunPanel} />
      </div>
      <p className="object-ai-note">Running against: {objectTitle}</p>
      <SegmentedControl label="Source" size="sm" value={runPromptSource} onChange={chooseSource} options={SOURCES} />
      {runPromptSource === 'bank' && <TemplatePicker run={run} promptTemplates={promptTemplates} />}
      <Field label="Prompt">
        {(ids) => (
          <Textarea
            id={ids.id}
            value={runPromptText}
            onChange={(e) => setRunPromptText(e.target.value)}
            rows={runPromptSource === 'custom' ? 6 : 5}
            placeholder={runPromptSource === 'custom' ? 'Type your prompt…' : 'Select a template or enable "Edit before running".'}
            disabled={runPromptSource === 'bank' && !runPromptEditFromBank && !!runTemplateId}
          />
        )}
      </Field>
      <details className="object-ai-context" open={runContextOpen} onToggle={(e) => setRunContextOpen((e.target as HTMLDetailsElement).open)}>
        <summary>Content sent to AI (from this object)</summary>
        <p className="object-ai-note">
          {(object?.content ?? '').slice(0, 800)}
          {(object?.content?.length ?? 0) > 800 ? '…' : ''}
        </p>
      </details>
      <div className="object-ai-row">
        <Field label="Provider">
          {(ids) => (
            <Select id={ids.id} value={runAiProviderId ?? ''} onChange={(e) => handleProviderChange(e.target.value)}>
              {(AI_PROVIDERS as Array<{ id: string; label: string }>).map((p, i) => (
                <option key={p.id} value={i === 0 ? '' : serverSelection(p.id)}>Default (server {p.label} key)</option>
              ))}
              {aiProviders.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({aiProviderLabel(p.provider_type)})</option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="AI model">
          {(ids) => (
            <Select id={ids.id} value={effectiveModel} onChange={(e) => setRunAiModel(e.target.value)}>
              {allowedModels.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </Select>
          )}
        </Field>
      </div>
      {notices.limitReached && (
        <Banner tone="warning" className="object-ai-banner">
          Daily AI limit reached (on the app key). Resets at midnight, or <Link to="/settings/ai">add your own key</Link>.
        </Banner>
      )}
      {error && <p className="object-ai-error" role="alert">{error}</p>}
      <Button variant="primary" onClick={onGenerateWithAI} loading={generatingAI}>
        {generatingAI ? 'Running…' : 'Run'}
      </Button>
      {hasOutput && (
        <div className="object-ai-output">
          <Badge tone="ai">AI-written</Badge>
          <Field label="Output" labelHidden>
            {(ids) => <Textarea id={ids.id} value={runOutput} onChange={(e) => setRunOutput(e.target.value)} rows={10} />}
          </Field>
        </div>
      )}
      {notices.inputTruncated && (
        <Banner tone="warning" className="object-ai-banner">This object is long, so only its first 50,000 characters were sent to the AI.</Banner>
      )}
      {notices.outputTruncated && (
        <Banner tone="warning" className="object-ai-banner">The AI hit its length limit, so this answer may be cut off.</Banner>
      )}
      <div className="object-ai-row">
        <Button variant="primary" onClick={onSaveOutputAsObject} disabled={savingRun || !runOutput.trim()}>
          {savingRun ? 'Saving…' : 'Save as new object'}
        </Button>
        <Button onClick={onSaveRun} disabled={savingRun}>Save run only</Button>
      </div>
      <ConfirmDialog
        open={confirmDiscard}
        title={generatingAI ? 'Stop generating?' : 'Discard the AI output?'}
        message={generatingAI ? 'The response in progress will be lost.' : "The generated text hasn't been saved."}
        confirmLabel={generatingAI ? 'Stop and close' : 'Discard'}
        cancelLabel={generatingAI ? 'Keep waiting' : 'Keep editing'}
        danger
        onConfirm={discardAndClose}
        onCancel={keepEditing}
      />
    </section>
  );
}
