import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { clear } from 'idb-keyval';
import { createTestQueryClient } from '../../test/queryTestUtils';
import { ToastProvider } from '../../components/ui/Toaster';
import { stubMatchMedia } from '../../test/matchMedia';
import { RunPromptPanel } from './AiPanel';
import { TEST_OBJECT } from './testUtils';
import type { useRunPrompt } from './hooks/useRunPrompt';

type Call = { table: string; ops: Array<[string, unknown[]]> };
type Run = ReturnType<typeof useRunPrompt>;

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../test/supabaseMock').mockSupabase> }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner', email: 'me@example.com' } }) }));
vi.mock('./Editor', () => ({ default: () => <textarea aria-label="Content" /> }));
vi.mock('../../lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('../../lib/notifications', () => ({ createNotification: vi.fn() }));
vi.mock('../../lib/webhooks', () => ({ deliverWebhookEvent: vi.fn() }));
vi.mock('../../lib/objectView', () => ({ touchObjectView: vi.fn() }));
vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));

import ObjectPage from './ObjectPage';
import { disposeAllSaveQueues } from './save/saveQueue';

const OBJ = { ...TEST_OBJECT, content_json: null };
const TEMPLATES = [
  { id: 'p1', name: 'Summarize', prompt_text: 'First prompt text', applies_to_types: null },
  { id: 'p2', name: 'Key points', prompt_text: 'Second prompt text', applies_to_types: ['note'] },
];
const RUN_ROW = { id: 'r1', created_at: '2026-12-01T00:00:00Z' };
const TRUNCATED = 'This object is long, so only its first 50,000 characters were sent to the AI.';

const has = (call: Call, m: string) => call.ops.some(([op]) => op === m);
/** When set, the next save hits a newer revision (as in ObjectPage.test's conflict test). */
let conflict = false;
/** Whose object it is, and the signed-in user's share on it (a shared editor has no Run prompt). */
let objectOwner = 'owner';
let myShare: unknown = null;
function respond(call: Call) {
  if (conflict && call.table === 'knowledge_objects' && has(call, 'update')) return { data: [], error: null };
  if (conflict && call.table === 'knowledge_objects' && call.ops.some(([m, a]) => m === 'select' && a[0] === 'revision, user_id, is_deleted')) {
    return { data: { revision: 9, user_id: 'owner', is_deleted: false }, error: null };
  }
  if (call.table === 'knowledge_objects' && has(call, 'maybeSingle')) return { data: { ...OBJ, user_id: objectOwner }, error: null };
  if (call.table === 'share_permissions' && has(call, 'maybeSingle')) return { data: myShare, error: null };
  if (call.table === 'prompt_templates') return { data: TEMPLATES, error: null };
  return { data: [], error: null };
}

let invoke: ReturnType<typeof vi.fn>;
// jsdom has no scrollIntoView; "View their version" scrolls the version list into view.
const realScrollIntoView = Element.prototype.scrollIntoView;
let scrollIntoView: ReturnType<typeof vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>>;
function renderPage(path = '/objects/o1') {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes><Route path="/objects/:id" element={<ObjectPage />} /></Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

/** Opens the AI mode from the action row and returns its region. */
async function openAi() {
  fireEvent.click(await screen.findByRole('button', { name: 'Run prompt' }));
  return screen.getByRole('region', { name: 'Run a prompt' });
}

/** Custom source, a typed prompt, Run. */
async function runCustom(region: HTMLElement) {
  fireEvent.click(within(region).getByRole('radio', { name: 'Custom prompt' }));
  fireEvent.change(within(region).getByLabelText('Prompt'), { target: { value: 'Summarise' } });
  await act(async () => { fireEvent.click(within(region).getByRole('button', { name: 'Run' })); });
}

beforeEach(async () => {
  await clear();
  conflict = false;
  objectOwner = 'owner';
  myShare = null;
  scrollIntoView = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
  Element.prototype.scrollIntoView = scrollIntoView;
  stubMatchMedia(() => false);
  sb.current!.calls.length = 0;
  sb.current!.respond = respond;
  invoke = vi.fn(async () => ({ data: { output: 'The answer', run: RUN_ROW }, error: null }));
  (sb.current!.client as unknown as { functions: unknown }).functions = { invoke };
});
afterEach(() => {
  Element.prototype.scrollIntoView = realScrollIntoView;
  vi.restoreAllMocks();
  disposeAllSaveQueues();
});

describe('AI mode in the side panel (board 14)', { timeout: 15_000 }, () => {
  it('"Run prompt" swaps the tabs for the "Run a prompt" region; ✕ brings them back and focuses Run prompt', async () => {
    renderPage();
    expect(await screen.findByRole('tablist', { name: 'Details' })).toBeInTheDocument();
    const region = await openAi();
    expect(screen.queryByRole('tablist', { name: 'Details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(within(region).getByRole('button', { name: 'Close Run a prompt' }));
    expect(screen.queryByRole('region', { name: 'Run a prompt' })).not.toBeInTheDocument();
    expect(screen.getByRole('tablist', { name: 'Details' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Run prompt' })).toHaveFocus());
  });

  it('shows the output in a card with the AI-written badge', async () => {
    renderPage();
    const region = await openAi();
    await runCustom(region);
    expect(within(region).getByText('AI-written')).toBeInTheDocument();
    expect(within(region).getByLabelText('Output')).toHaveValue('The answer');
  });

  it('a truncated response shows the warning Banner in the panel, not a toast', async () => {
    invoke.mockResolvedValue({ data: { output: 'The answer', run: RUN_ROW, truncated: true, output_truncated: true }, error: null });
    renderPage();
    const region = await openAi();
    await runCustom(region);
    const alerts = within(region).getAllByRole('alert');
    expect(alerts.map((a) => a.textContent)).toEqual([
      TRUNCATED,
      'The AI hit its length limit, so this answer may be cut off.',
    ]);
    // One copy only: the Banner. The toast is gone.
    expect(screen.getAllByText(TRUNCATED)).toHaveLength(1);
  });

  it('the app-key quota error shows the daily limit Banner with a link to the AI settings', async () => {
    const body = { error: 'Daily limit reached', code: 'SERVER_KEY_QUOTA', hint: 'The shared Claude key allows 20 runs per day.' };
    invoke.mockResolvedValue({ data: null, error: { message: 'Edge Function returned a non-2xx status code', context: { json: async () => body } } });
    renderPage();
    const region = await openAi();
    await runCustom(region);
    const banner = await within(region).findByRole('alert');
    expect(banner).toHaveTextContent('Daily AI limit reached (on the app key). Resets at midnight, or add your own key.');
    expect(within(banner).getByRole('link', { name: 'add your own key' })).toHaveAttribute('href', '/settings/ai');
  });

  it('keeps the Custom source tab, the template select, Provider and AI model', async () => {
    renderPage();
    const region = await openAi();
    expect(within(region).getByRole('radio', { name: 'Prompt Bank' })).toHaveAttribute('aria-checked', 'true');
    expect(within(region).getByRole('radio', { name: 'Custom prompt' })).toBeInTheDocument();
    expect(within(region).getByLabelText('Provider').tagName).toBe('SELECT');
    expect(within(region).getByLabelText('AI model').tagName).toBe('SELECT');
    // The template select (it also stands in for the old Synthesize strip): picking one fills the prompt.
    const template = await within(region).findByLabelText('Template');
    expect(within(template).getAllByRole('option').map((o) => o.textContent)).toEqual(['Select a prompt', 'Summarize', 'Key points']);
    fireEvent.change(template, { target: { value: 'p2' } });
    await waitFor(() => expect(within(region).getByLabelText('Prompt')).toHaveValue('Second prompt text'));
    expect(within(region).getByRole('button', { name: 'Save run only' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Save as new object' })).toBeInTheDocument();
  });

  it('"Run prompt" again while open keeps the output and goes to the panel heading', async () => {
    renderPage();
    const region = await openAi();
    await runCustom(region);
    fireEvent.click(screen.getByRole('button', { name: 'Run prompt' }));
    expect(within(region).getByLabelText('Output')).toHaveValue('The answer');
    expect(within(region).getByRole('heading', { name: 'Run a prompt' })).toHaveFocus();
  });

  it('emptying the output keeps the Output box, so new text can be typed', async () => {
    renderPage();
    const region = await openAi();
    await runCustom(region);
    const output = within(region).getByLabelText('Output');
    output.focus();
    fireEvent.change(output, { target: { value: '' } });
    expect(within(region).getByLabelText('Output')).toBe(output);
    expect(output).toHaveFocus();
  });

  it('a failed run shows its error once, in the panel, not in the page', async () => {
    invoke.mockResolvedValue({ data: { error: 'Model is busy' }, error: null });
    renderPage();
    const region = await openAi();
    await runCustom(region);
    expect(within(region).getByRole('alert')).toHaveTextContent('Model is busy');
    expect(document.querySelector('.ui-page-error')).toBeNull();
  });

  it('"View their version" from the AI mode closes it, shows History and focuses its tab', async () => {
    conflict = true;
    renderPage();
    const region = await openAi();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'New' } });
    const copy = 'This object changed somewhere else. Nothing has been overwritten.';
    expect(await screen.findByText(copy, undefined, { timeout: 5000 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View their version' }));
    expect(region).not.toBeInTheDocument();
    const history = screen.getByRole('tab', { name: 'History', selected: true });
    expect(screen.getByRole('tabpanel', { name: 'History' })).toBeVisible();
    expect(history).toBeInTheDocument();
    // Not back to Run prompt: the user asked for History.
    await waitFor(() => expect(history).toHaveFocus());
    await act(() => new Promise<void>((r) => { requestAnimationFrame(() => r()); }));
    expect(scrollIntoView).toHaveBeenCalled();
  });

  it('opened by Ctrl+Shift+R with no Run prompt to return to (a shared editor), closing focuses the selected tab', async () => {
    objectOwner = 'someone';
    myShare = { id: 's', role: 'editor' };
    renderPage();
    await screen.findByRole('tablist', { name: 'Details' });
    expect(screen.queryByRole('button', { name: 'Run prompt' })).not.toBeInTheDocument();
    // The shortcut needs the templates, which load after the page: press until it opens.
    const region = await waitFor(() => {
      fireEvent.keyDown(document, { ctrlKey: true, shiftKey: true, key: 'R' });
      return screen.getByRole('region', { name: 'Run a prompt' });
    });
    fireEvent.click(within(region).getByRole('button', { name: 'Close Run a prompt' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Connections', selected: true })).toHaveFocus());
  });

  it('below 1280 px the AI mode opens the drawer on its heading; closing the drawer closes it', async () => {
    stubMatchMedia((q) => q.includes('1279px'));
    renderPage('/objects/o1?runPrompt=p1');
    const drawer = await screen.findByRole('dialog', { name: 'Details' });
    const region = within(drawer).getByRole('region', { name: 'Run a prompt' });
    await waitFor(() => expect(within(region).getByRole('heading', { name: 'Run a prompt' })).toHaveFocus());
    // Two distinct closes: the drawer's and the AI mode's.
    expect(within(region).getByRole('button', { name: 'Close Run a prompt' })).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Details' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Run a prompt' })).not.toBeInTheDocument();
  });

  it('?runPrompt=p1 opens the AI mode with p1 selected', async () => {
    renderPage('/objects/o1?runPrompt=p1');
    const region = await screen.findByRole('region', { name: 'Run a prompt' });
    expect(within(region).getByLabelText('Template')).toHaveValue('p1');
    await waitFor(() => expect(within(region).getByLabelText('Prompt')).toHaveValue('First prompt text'));
  });
});

const PANEL_TEMPLATES = [{ id: 'p2', name: 'Any', prompt_text: 'b', applies_to_types: null }];

function makeRun(overrides: Partial<Run> = {}): Run {
  return {
    showRunPanel: true, openRunPanel: vi.fn(), requestCloseRunPanel: vi.fn(), confirmDiscard: false,
    discardAndClose: vi.fn(), keepEditing: vi.fn(), applicableTemplates: PANEL_TEMPLATES, aiProviders: [],
    runPromptSource: 'bank', setRunPromptSource: vi.fn(), runTemplateId: '', setRunTemplateId: vi.fn(),
    runPromptText: '', setRunPromptText: vi.fn(), runPromptEditFromBank: false, setRunPromptEditFromBank: vi.fn(),
    runAiProviderId: null, setRunAiProviderId: vi.fn(), runAiModel: '', setRunAiModel: vi.fn(),
    runContextOpen: false, setRunContextOpen: vi.fn(), generatingAI: false, runOutput: '', setRunOutput: vi.fn(),
    savingRun: false, onGenerateWithAI: vi.fn(), onSaveRun: vi.fn(), onSaveOutputAsObject: vi.fn(),
    notices: { inputTruncated: false, outputTruncated: false, limitReached: false },
    ...overrides,
  } as unknown as Run;
}

const panel = (run: Run) => (
  <MemoryRouter><RunPromptPanel object={TEST_OBJECT} run={run} promptTemplates={PANEL_TEMPLATES as never} error="" /></MemoryRouter>
);

describe('RunPromptPanel', () => {
  it('Escape closes it at once when there is no output', () => {
    const run = makeRun();
    render(panel(run));
    fireEvent.keyDown(screen.getByLabelText('Prompt'), { key: 'Escape' });
    expect(run.requestCloseRunPanel).toHaveBeenCalledTimes(1);
  });

  it('asks before discarding output; Escape on the confirm answers the confirm, not the panel', () => {
    const run = makeRun({ runOutput: 'x', confirmDiscard: true });
    render(panel(run));
    expect(screen.getByRole('dialog', { name: 'Discard the AI output?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(run.keepEditing).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(run.discardAndClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(run.keepEditing).toHaveBeenCalledTimes(2);
    expect(run.requestCloseRunPanel).not.toHaveBeenCalled();
  });

  it('labels every field', () => {
    render(panel(makeRun({ runOutput: 'x' })));
    expect(screen.getByLabelText('Prompt').tagName).toBe('TEXTAREA');
    expect(screen.getByLabelText('Output').tagName).toBe('TEXTAREA');
    expect(screen.getByLabelText('Template').tagName).toBe('SELECT');
    expect(screen.getByLabelText('Provider').tagName).toBe('SELECT');
    expect(screen.getByLabelText('AI model').tagName).toBe('SELECT');
  });

  it('offers to stop generating', () => {
    const run = makeRun({ generatingAI: true, confirmDiscard: true });
    render(panel(run));
    const confirm = screen.getByRole('dialog', { name: 'Stop generating?' });
    expect(confirm).toHaveAccessibleDescription('The response in progress will be lost.');
    fireEvent.click(screen.getByRole('button', { name: 'Keep waiting' }));
    expect(run.keepEditing).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Stop and close' }));
    expect(run.discardAndClose).toHaveBeenCalledTimes(1);
  });
});
