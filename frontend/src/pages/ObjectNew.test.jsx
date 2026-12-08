import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stubMatchMedia } from '../test/matchMedia';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';
import { deferred } from '../features/object/testUtils';

const sb = vi.hoisted(() => ({ current: null }));
vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
vi.mock('../components/BlockNoteEditor', () => ({
  default: ({ value, onChange }) => <textarea aria-label="Body" value={value} onChange={(e) => onChange(e.target.value)} />,
}));
const side = vi.hoisted(() => ({ logAudit: vi.fn(), deliverWebhookEvent: vi.fn(), createNotification: vi.fn() }));
vi.mock('../lib/audit', () => ({ logAudit: side.logAudit }));
vi.mock('../lib/webhooks', () => ({ deliverWebhookEvent: side.deliverWebhookEvent }));
vi.mock('../lib/notifications', () => ({ createNotification: side.createNotification }));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', async (orig) => ({ ...(await orig()), useNavigate: () => navigate }));

import ObjectNew from './ObjectNew';
import { getDraft, DRAFT_KEYS, DRAFT_OWNER_KEY } from '../lib/draftStorage';
import { qk } from '../data/keys';

const OK = { data: [], error: null };
const now = new Date().toISOString();
const isObjectInsert = (call) => call.table === 'knowledge_objects' && call.ops.some(([m]) => m === 'insert');

/** The bodies of every `@media <query> { … }` block in `css`, braces matched. */
function mediaBlocks(css, query) {
  const blocks = [];
  let at = css.indexOf(`@media ${query} {`);
  while (at !== -1) {
    const start = css.indexOf('{', at) + 1;
    let depth = 1;
    let i = start;
    for (; i < css.length && depth > 0; i += 1) depth += css[i] === '{' ? 1 : css[i] === '}' ? -1 : 0;
    blocks.push(css.slice(start, i - 1));
    at = css.indexOf(`@media ${query} {`, i);
  }
  return blocks;
}

function renderNew(client = createTestQueryClient(), path = '/objects/new') {
  render(
    <QueryClientProvider client={client}>
      <ToastProvider><MemoryRouter initialEntries={[path]}><ObjectNew /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sb.current.calls.length = 0;
  sb.current.respond = () => OK;
  navigate.mockReset();
  Object.values(side).forEach((f) => f.mockReset());
});

describe('ObjectNew', () => {
  it('pre-fills the title from ?title= (the palette Create action)', () => {
    renderNew(undefined, '/objects/new?title=Hello');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Hello');
  });

  it('with ?title=, leaves an older draft alone until the form is edited', async () => {
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'owner');
    sessionStorage.setItem(DRAFT_KEYS.new, JSON.stringify({ form: { title: 'Old draft', content: 'x' } }));
    const before = getDraft(DRAFT_KEYS.new);
    expect(before.form.title).toBe('Old draft');
    renderNew(undefined, '/objects/new?title=Hello');
    expect(screen.getByRole('textbox', { name: 'Title' })).toHaveValue('Hello');
    await new Promise((r) => setTimeout(r, 600));
    expect(getDraft(DRAFT_KEYS.new)).toEqual(before);
  });

  it('opens the new object before the insert finishes; the audit waits for it', async () => {
    const insert = deferred();
    sb.current.respond = (call) => (isObjectInsert(call) ? insert.promise : OK);
    const client = renderNew();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Fresh idea' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [path, opts] = navigate.mock.calls[0];
    expect(path).toMatch(/^\/objects\/[0-9a-f-]{36}$/);
    expect(opts).toEqual({ replace: true });
    const id = path.split('/').pop();
    expect(client.getQueryData(qk.object.detail(id))).toMatchObject({ id, title: 'Fresh idea', user_id: 'owner' });
    const sent = sb.current.calls.find(isObjectInsert).ops.find(([m]) => m === 'insert')[1][0];
    expect(sent).toMatchObject({ id, user_id: 'owner', title: 'Fresh idea', type: 'note' });
    expect(sent.slug).toMatch(/^fresh-idea-/);
    expect(side.logAudit).not.toHaveBeenCalled();
    await act(async () => { insert.resolve(OK); await Promise.resolve(); });
    await waitFor(() => expect(side.logAudit).toHaveBeenCalledWith('owner', expect.anything(), expect.anything(), id, expect.objectContaining({ title: 'Fresh idea' })));
    expect(side.deliverWebhookEvent).toHaveBeenCalledWith('object.created', expect.objectContaining({ objectId: id }));
    expect(side.createNotification).toHaveBeenCalled();
  });

  it('keeps the form draft until the insert lands, and keeps it if the insert fails', async () => {
    const DOWN = { data: null, error: { code: 'PGRST000', message: 'down' } };
    const first = deferred();
    sb.current.respond = (call) => (isObjectInsert(call) ? first.promise : OK);
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'owner');
    renderNew();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Keep me' } });
    await waitFor(() => expect(getDraft(DRAFT_KEYS.new)?.form?.title).toBe('Keep me'));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(getDraft(DRAFT_KEYS.new)?.form?.title).toBe('Keep me');
    await act(async () => { first.resolve(DOWN); await Promise.resolve(); });
    expect(getDraft(DRAFT_KEYS.new)?.form?.title).toBe('Keep me');
  });

  it('clears the form draft once the insert lands', async () => {
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'owner');
    renderNew();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Done' } });
    await waitFor(() => expect(getDraft(DRAFT_KEYS.new)?.form?.title).toBe('Done'));
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(side.logAudit).toHaveBeenCalled());
    expect(getDraft(DRAFT_KEYS.new)).toBeFalsy();
  });
});

describe('ObjectNew form (A6, M10, A11)', () => {
  const withTaxonomy = () => {
    sb.current.respond = (call) => {
      if (call.table === 'domains') return { data: [{ id: 'd1', name: 'Work' }, { id: 'd2', name: 'Home' }], error: null };
      if (call.table === 'tags') return { data: [{ id: 't1', name: 'urgent' }], error: null };
      return OK;
    };
  };
  const narrow = () => stubMatchMedia((q) => q.includes('max-width: 768px'));

  afterEach(() => { vi.restoreAllMocks(); });

  it('adds a domain only on Enter', async () => {
    withTaxonomy();
    renderNew();
    const input = await screen.findByRole('combobox', { name: 'Add domain' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.queryByRole('button', { name: /^Remove domain/ })).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByRole('button', { name: 'Remove domain Work' })).toBeInTheDocument();
  });

  it('names chip removes and removes the chip', async () => {
    withTaxonomy();
    renderNew();
    const input = await screen.findByRole('combobox', { name: 'Add tag' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag urgent' }));
    expect(screen.queryByRole('button', { name: 'Remove tag urgent' })).not.toBeInTheDocument();
  });

  it.each([['wide', () => stubMatchMedia(() => false)], ['narrow', narrow]])('has exactly one submit button on %s screens', (_name, stub) => {
    stub();
    renderNew();
    expect(screen.getAllByRole('button', { name: 'Create' })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: 'Cancel' })).toHaveLength(1);
  });

  it('on narrow screens Create sits in a bar at the end of the form, stuck above the bottom nav (M10)', () => {
    narrow();
    renderNew();
    const create = screen.getByRole('button', { name: 'Create' });
    const bar = create.closest('.object-new-submit-bar');
    expect(bar).not.toBeNull();
    expect(bar).toContainElement(screen.getByRole('link', { name: 'Cancel' }));
    // The form's last child, after the properties: sticky, it stays in reach over the whole form.
    expect(bar.parentElement.lastElementChild).toBe(bar);
    expect(bar.parentElement.tagName).toBe('FORM');
    expect(screen.getByLabelText('Source').compareDocumentPosition(create) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('complementary', { name: 'Details' })).not.toContainElement(create);
    // jsdom applies no CSS: check the rules in the 768 px block that keep it in reach.
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../features/object/ObjectPage.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const mobile = mediaBlocks(css, '(max-width: 768px)').join('\n');
    const rule = mobile.match(/\.object-new-submit-bar\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/position:\s*sticky/);
    expect(rule).toMatch(/bottom:\s*var\(--mobile-nav-offset\)/);
    // Not a grid there: a sticky grid item is held to its own row, so the bar could never move.
    expect(mobile.match(/\.object-new\s*\{([^}]*)\}/)?.[1] ?? '').toMatch(/display:\s*block/);
    // A focused field scrolls clear of the bar.
    expect(mobile).toMatch(/\.object-new [^{]*input[^{]*\{[^}]*scroll-margin-bottom:\s*calc\(var\(--mobile-nav-offset\)/);
  });

  it('keeps Create in the panel action row on wide screens', () => {
    stubMatchMedia(() => false);
    renderNew();
    expect(document.querySelector('.object-new-submit-bar')).toBeNull();
    expect(screen.getByRole('complementary', { name: 'Details' })).toContainElement(screen.getByRole('button', { name: 'Create' }));
  });

  it('an empty title still gives the page heading a name; typing one names it', () => {
    stubMatchMedia(() => false);
    renderNew();
    expect(screen.getByRole('heading', { level: 1, name: 'Untitled' })).toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Plans' } });
    expect(screen.getByRole('heading', { level: 1, name: 'Plans' })).toBeInTheDocument();
  });

  it('uses the object layout: title and body in the editor column, a Properties tab, Create in the panel action row', () => {
    stubMatchMedia(() => false);
    renderNew();
    const title = screen.getByRole('textbox', { name: 'Title' });
    expect(title).toHaveClass('notion-title-input');
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([title.closest('h1')]);
    expect(screen.getByLabelText('Body')).toBeInTheDocument();
    // Named as on the object page: a "Details" panel whose one tab is Properties.
    const side = screen.getByRole('complementary', { name: 'Details' });
    expect(within(side).getByRole('tablist', { name: 'Details' })).toBeInTheDocument();
    expect(within(side).getByRole('tab', { name: 'Properties' })).toHaveAttribute('aria-selected', 'true');
    const panel = within(side).getByRole('tabpanel', { name: 'Properties' });
    for (const label of ['Type', 'Template', 'Status', 'Source']) expect(within(panel).getByLabelText(label)).toBeInTheDocument();
    const create = within(side).getByRole('button', { name: 'Create' });
    expect(create).toHaveClass('ui-button--primary');
    expect(create).toHaveAttribute('type', 'submit');
    expect(create.compareDocumentPosition(within(side).getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('?template= selects the template and shows its fields in the editor column', async () => {
    const schema = { titleField: 'name', fields: [{ key: 'name', label: 'Meeting', type: 'text', required: true }, { key: 'agenda', label: 'Agenda', type: 'textarea' }] };
    sb.current.respond = (call) => (call.table === 'templates'
      ? { data: [{ id: 'tpl1', name: 'Meeting notes', description: null, schema, created_at: now, updated_at: now }], error: null }
      : OK);
    renderNew(undefined, '/objects/new?template=tpl1');
    expect(await screen.findByLabelText('Meeting (required)')).toBeInTheDocument();
    expect(screen.getByLabelText('Template')).toHaveValue('tpl1');
    expect(screen.getAllByRole('heading', { level: 1 }).map((h) => h.textContent)).toEqual(['Meeting notes']);
    expect(screen.getByLabelText('Agenda').tagName).toBe('TEXTAREA');
    expect(screen.queryByRole('textbox', { name: 'Title' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Meeting (required)'), { target: { value: 'Standup' } });
    fireEvent.change(screen.getByLabelText('Agenda'), { target: { value: 'Plans' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const sent = sb.current.calls.find(isObjectInsert).ops.find(([m]) => m === 'insert')[1][0];
    expect(sent).toMatchObject({ title: 'Standup', content: 'Agenda:\nPlans' });
  });

  it("asks for a bookmark URL right under the title", () => {
    stubMatchMedia(() => false);
    renderNew();
    expect(screen.queryByLabelText('Bookmark URL')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'bookmark' } });
    const url = screen.getByLabelText('Bookmark URL');
    expect(url).toHaveAttribute('type', 'url');
    const title = screen.getByRole('textbox', { name: 'Title' });
    const body = screen.getByLabelText('Body');
    expect(title.compareDocumentPosition(url) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(url.compareDocumentPosition(body) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.change(url, { target: { value: 'https://example.com' } });
    expect(screen.getByLabelText('URL')).toHaveValue('https://example.com');
  });
});
