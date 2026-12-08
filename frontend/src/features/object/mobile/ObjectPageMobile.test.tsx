import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within, act } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { clear } from 'idb-keyval';
import { createTestQueryClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';
import { stubMatchMedia } from '../../../test/matchMedia';
import { stubVisualViewport } from '../../../test/visualViewport';

// The object page at ≤ 768 px (Task 20). The mocks are ObjectPage.test.tsx's, trimmed.
type Call = { table: string; ops: Array<[string, unknown[]]> };
type Result = { data: unknown; error: unknown };

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});

const auth = vi.hoisted(() => ({ currentUser: 'owner' }));
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: auth.currentUser, timezone: 'Africa/Accra' } }) }));
vi.mock('../Editor', () => ({ default: () => <textarea aria-label="Content" /> }));
vi.mock('../../../components/BlockNoteViewer', () => ({ default: () => null }));
vi.mock('../../../lib/audit', () => ({ logAudit: vi.fn() }));
vi.mock('../../../lib/notifications', () => ({ createNotification: vi.fn() }));
vi.mock('../../../lib/webhooks', () => ({ deliverWebhookEvent: vi.fn() }));
vi.mock('../../../lib/objectView', () => ({ touchObjectView: vi.fn() }));
vi.mock('../../../lib/reportError', () => ({ reportError: vi.fn() }));

const cs = vi.hoisted(() => ({ failed: null as null | { error: unknown; retry: () => void } }));
vi.mock('../../../data/createObject', async (orig) => {
  const real = await orig<typeof import('../../../data/createObject')>();
  return {
    ...real,
    useCreateState: (id: string | undefined) => {
      const state = real.useCreateState(id);
      return cs.failed ? { status: 'failed' as const, ...cs.failed } : state;
    },
  };
});

import ObjectPage from '../ObjectPage';
import { disposeAllSaveQueues } from '../save/saveQueue';

const OBJ = {
  id: 'o1', user_id: 'owner', type: 'note', title: 'First', content: 'body', content_json: null, summary: 'S', key_points: [],
  is_deleted: false, revision: 3, current_version: 2, status: 'active', source: null, cover_url: null, due_at: null, remind_at: null,
  updated_at: '2026-11-01T00:00:00Z', created_at: '2026-11-01T00:00:00Z', is_pinned: false,
};
const VERSION = { id: 'v1', version: 1, title: 'Old', created_at: '2026-10-01T00:00:00Z' };

let myShare: unknown = null;
let links = false;
/** A prompt template, so Ctrl+Shift+R opens the AI mode. */
let templates = false;
/** The object row never arrives: the page stays on its loading state. */
let missing = false;

const has = (call: Call, m: string) => call.ops.some(([op]) => op === m);
const eqArg = (call: Call, col: string) => call.ops.find(([op, a]) => op === 'eq' && a[0] === col)?.[1][1];

function respond(call: Call): Result {
  if (call.table === 'knowledge_objects' && has(call, 'maybeSingle')) return { data: missing ? null : OBJ, error: null };
  if (call.table === 'prompt_templates' && templates) {
    return { data: [{ id: 'p1', name: 'Summarize', prompt_text: 'Summarize this', applies_to_types: null }], error: null };
  }
  if (call.table === 'share_permissions' && has(call, 'maybeSingle')) return { data: myShare, error: null };
  if (call.table === 'knowledge_object_versions' && !has(call, 'maybeSingle')) return { data: [VERSION], error: null };
  // One link out and one backlink.
  if (call.table === 'link_edges' && links) {
    return eqArg(call, 'from_object_id')
      ? { data: [{ id: 'e1', to_object_id: 'o2', relationship_type: 'references' }], error: null }
      : { data: [{ id: 'e2', from_object_id: 'o3', relationship_type: 'supports' }], error: null };
  }
  return { data: [], error: null };
}

function renderPage() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={['/objects/o1']}>
          <Routes>
            <Route path="/objects/:id" element={<ObjectPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const titleBox = () => screen.findByRole('textbox', { name: 'Title' });

beforeEach(async () => {
  await clear();
  auth.currentUser = 'owner';
  myShare = null;
  links = false;
  templates = false;
  missing = false;
  cs.failed = null;
  sb.current!.calls.length = 0;
  sb.current!.respond = respond;
  sb.current!.rpc.mockReset();
  sb.current!.rpc.mockResolvedValue({ data: [], error: null });
  stubMatchMedia((q) => q === '(max-width: 768px)' || q === '(max-width: 1279px)');
});
let viewport: ReturnType<typeof stubVisualViewport> | null = null;
afterEach(() => {
  viewport?.restore();
  viewport = null;
  vi.restoreAllMocks();
  disposeAllSaveQueues();
});

describe('ObjectPage on mobile (≤ 768 px)', { timeout: 15_000 }, () => {
  it('no side panel or tabs: a toolbar with "Links 2", "AI", "Share", "Details"; one back link; Pin and More on top', async () => {
    links = true;
    renderPage();
    await titleBox();
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.queryByRole('complementary', { name: 'Details' })).not.toBeInTheDocument();
    const toolbar = screen.getByRole('toolbar', { name: 'Object' });
    await waitFor(() => expect(within(toolbar).getAllByRole('button').map((b) => b.textContent)).toEqual(['Links 2', 'AI', 'Share', 'Details']));
    expect(screen.getAllByRole('link', { name: /^Back to/ })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to All objects' })).toHaveAttribute('href', '/objects');
    expect(screen.getByRole('button', { name: 'Pin' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeInTheDocument();
    // The eyebrow: the type, then the first domain when there is one (none here).
    expect(document.querySelector('.object-eyebrow')).toHaveTextContent(/^note$/i);
  });

  it('"Details" opens a sheet named "Details" with Status; closing it puts focus back on "Details"', async () => {
    renderPage();
    await titleBox();
    const details = screen.getByRole('button', { name: 'Details' });
    details.focus();
    fireEvent.click(details);
    const sheet = await screen.findByRole('dialog', { name: 'Details' });
    expect(within(sheet).getByRole('combobox', { name: 'Status' })).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(details).toHaveFocus());
  });

  it('More → "Version history" opens a sheet named "Version history"; More also has Files & export, Duplicate, Move to Trash', async () => {
    renderPage();
    await titleBox();
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    for (const name of ['Version history', 'Files & export', 'Duplicate', 'Move to Trash']) {
      expect(screen.getByRole('menuitem', { name })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole('menuitem', { name: 'Version history' }));
    const sheet = await screen.findByRole('dialog', { name: 'Version history' });
    expect(await within(sheet).findByRole('button', { name: 'Restore version 1' })).toBeInTheDocument();
  });

  it('"+ Add" under the title opens the Details sheet', async () => {
    renderPage();
    await titleBox();
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(await screen.findByRole('dialog', { name: 'Details' })).toBeInTheDocument();
  });

  it('"AI" opens the AI sheet on its "Run a prompt" heading; closing it puts focus back on "AI"', async () => {
    renderPage();
    await titleBox();
    const ai = screen.getByRole('button', { name: 'AI' });
    ai.focus();
    fireEvent.click(ai);
    const sheet = await screen.findByRole('dialog', { name: 'AI' });
    await waitFor(() => expect(within(sheet).getByRole('heading', { name: 'Run a prompt' })).toHaveFocus());
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close Run a prompt' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(ai).toHaveFocus());
  });

  it('while a create is unfinished, the toolbar is inert, Pin and More wait, and "+ Add" opens no sheet', async () => {
    cs.failed = { error: { message: 'Failed to fetch' }, retry: vi.fn() };
    renderPage();
    expect((await titleBox()).closest('[inert]')).toBeNull();
    expect(screen.getByRole('toolbar', { name: 'Object', hidden: true }).closest('[inert]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Pin' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'More actions' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('a viewer gets Links and Details only, and no Pin', async () => {
    auth.currentUser = 'v';
    myShare = { id: 's', role: 'viewer' };
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'First' });
    expect(within(screen.getByRole('toolbar', { name: 'Object' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Links 0', 'Details']);
    expect(screen.queryByRole('button', { name: 'Pin' })).not.toBeInTheDocument();
  });

  it('typing in the Details sheet (keyboard up) still returns focus to "Details" when it closes', async () => {
    viewport = stubVisualViewport(812, 812);
    renderPage();
    await titleBox();
    const details = screen.getByRole('button', { name: 'Details' });
    details.focus();
    fireEvent.click(details);
    const sheet = await screen.findByRole('dialog', { name: 'Details' });
    act(() => viewport!.resize(400));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(details).toHaveFocus());
    expect(details.isConnected).toBe(true);
  });

  it('More → Version history: closing the sheet returns focus to More', async () => {
    renderPage();
    await titleBox();
    const more = screen.getByRole('button', { name: 'More actions' });
    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Version history' }));
    const sheet = await screen.findByRole('dialog', { name: 'Version history' });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(more).toHaveFocus());
  });

  it('closing the Share sheet returns focus to "Share", even after typing in it', async () => {
    viewport = stubVisualViewport(812, 812);
    renderPage();
    await titleBox();
    const share = screen.getByRole('button', { name: 'Share' });
    share.focus();
    fireEvent.click(share);
    const sheet = await screen.findByRole('dialog', { name: 'Share "First"' });
    act(() => viewport!.resize(400));
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(share).toHaveFocus());
  });

  it('while the object loads there is a back pill, as the top bar has once it is shown', async () => {
    renderPage();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to All objects' })).toHaveAttribute('href', '/objects');
    await titleBox();
    expect(screen.getAllByRole('link', { name: /^Back to/ })).toHaveLength(1);
  });

  it('an object that is gone says so, with a link back to Home', async () => {
    missing = true;
    renderPage();
    expect(await screen.findByText("That item doesn't exist or was deleted.")).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('link', { name: 'Back to Home' })).toHaveAttribute('href', '/');
  });

  it('Ctrl+Shift+R over the Details sheet swaps it for the AI sheet; closing AI returns focus to "AI"', async () => {
    templates = true;
    renderPage();
    await titleBox();
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    const details = await screen.findByRole('dialog', { name: 'Details' });
    // The shortcut is ignored while typing: focus the sheet's Close, not a field.
    within(details).getByRole('button', { name: 'Close' }).focus();
    // The templates load after the page: press until the AI sheet opens.
    const ai = await waitFor(() => {
      fireEvent.keyDown(document, { ctrlKey: true, shiftKey: true, key: 'R' });
      return screen.getByRole('dialog', { name: 'AI' });
    });
    // One sheet at a time: Details is closed, not left under the AI sheet's scrim.
    expect(screen.queryByRole('dialog', { name: 'Details' })).not.toBeInTheDocument();
    fireEvent.click(within(ai).getByRole('button', { name: 'Close Run a prompt' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('button', { name: 'AI' })).toHaveFocus());
    // Details stays closed: it doesn't come back once AI is gone.
    expect(screen.queryByRole('dialog', { name: 'Details' })).not.toBeInTheDocument();
  });
});
