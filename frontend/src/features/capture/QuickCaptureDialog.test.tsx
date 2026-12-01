import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { ReactNode } from 'react';
import { screen, fireEvent, waitFor, cleanup, within, act } from '@testing-library/react';
import { onlineManager } from '@tanstack/react-query';
import { getDraft, DRAFT_KEYS, DRAFT_OWNER_KEY } from '../../lib/draftStorage';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { ToastProvider } from '../../components/ui/Toaster';
import type { mockSupabase } from '../../test/supabaseMock';
import { axeViolations } from '../../test/axe';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof mockSupabase> }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('../shell/NotificationCenter', () => ({ default: () => <button type="button">Notifications</button> }));
// `boom.on`: the editor throws while rendering (a broken form inside the dialog).
const boom = vi.hoisted(() => ({ on: false }));
vi.mock('../../components/BlockNoteEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (v: string) => void }) => {
    if (boom.on) throw new Error('editor failed');
    return <textarea aria-label="Content" value={value} onChange={(e) => onChange(e.target.value)} />;
  },
}));
vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));
const side = vi.hoisted(() => ({
  createObject: vi.fn(),
  logAudit: vi.fn(),
  deliverWebhookEvent: vi.fn(),
  createNotification: vi.fn(),
}));
vi.mock('../../data/createObject', () => ({ createObject: side.createObject }));
vi.mock('../../lib/audit', () => ({ logAudit: side.logAudit }));
vi.mock('../../lib/webhooks', () => ({ deliverWebhookEvent: side.deliverWebhookEvent }));
vi.mock('../../lib/notifications', () => ({ createNotification: side.createNotification }));
// Counts imports of the lazy form module: the factory runs on the first import only.
const loads = vi.hoisted(() => ({ n: 0 }));
vi.mock('./QuickCaptureForm', async (importOriginal) => {
  loads.n += 1;
  return importOriginal();
});

import AppLayout from '../shell/AppLayout';

function Where() {
  return <output data-testid="where">{useLocation().pathname}</output>;
}

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  stubMatchMedia(() => false);
  Element.prototype.scrollIntoView = () => {};
  sessionStorage.clear();
  boom.on = false;
  Object.values(side).forEach((f) => f.mockReset());
  side.createObject.mockImplementation(({ onCreated }: { onCreated: (id: string) => void }) => {
    onCreated('obj-1');
    return 'obj-1';
  });
});
afterEach(() => {
  onlineManager.setOnline(true);
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

const mount = (path = '/settings', page: ReactNode = <><p>Page</p><input aria-label="Filter" /></>) => renderWithClient(
  <ToastProvider>
    <MemoryRouter initialEntries={[path]}>
      <AppLayout>{page}</AppLayout>
      <Where />
    </MemoryRouter>
  </ToastProvider>,
);

const captureButton = () => screen.getByRole('button', { name: 'Capture' });
const openWithShortcut = (target: Element = document.body) => fireEvent.keyDown(target, { key: 'Q', ctrlKey: true, shiftKey: true });
const dialog = () => screen.getByRole('dialog', { name: 'Quick capture' });
const titleField = () => screen.findByRole('textbox', { name: 'Title' });

describe('QuickCaptureDialog', () => {
  // First on purpose: the module-load counter only counts the first import in this file.
  it('does not import the form module until the dialog opens', async () => {
    mount();
    expect(loads.n).toBe(0);
    fireEvent.click(captureButton());
    await titleField();
    expect(loads.n).toBe(1);
  });

  it('Ctrl+Shift+Q opens "Quick capture", also while typing in a text input, and stays on the page', async () => {
    mount();
    const filter = screen.getByRole('textbox', { name: 'Filter' });
    filter.focus();
    openWithShortcut(filter);
    expect(dialog()).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    expect(within(dialog()).getByText('Esc')).toBeInTheDocument();
    await titleField();
  });

  it('Save with no content shows the required-field error', async () => {
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('Title and content are required.');
    expect(side.createObject).not.toHaveBeenCalled();
  });

  it('Save creates the object and its notification, toasts "Captured" with Open, and closes', async () => {
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'details' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Quick capture' })).toBeNull());
    expect(side.createObject).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u1', row: expect.objectContaining({ type: 'note', title: 'Thought', content: 'details' }) }),
      expect.anything(),
    );
    expect(side.createNotification).toHaveBeenCalledWith('u1', 'object_created', 'Quick capture', 'Thought', { type: 'knowledge_object', id: 'obj-1' });
    expect(screen.getByText('Captured')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/obj-1');
  });

  it('Ctrl/⌘+Enter saves too', async () => {
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    const content = screen.getByRole('textbox', { name: 'Content' });
    fireEvent.change(content, { target: { value: 'details' } });
    fireEvent.keyDown(content, { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(side.createObject).toHaveBeenCalledTimes(1));
  });

  it('with "Capture another" on, it stays open with an empty title after saving', async () => {
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'First' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'one' } });
    const another = within(dialog()).getByRole('switch', { name: 'Capture another' });
    fireEvent.click(another);
    expect(another).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(side.createObject).toHaveBeenCalledTimes(1));
    expect(dialog()).toBeInTheDocument();
    expect(await titleField()).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Content' })).toHaveValue('');
    expect(screen.getByText('Captured')).toBeInTheDocument();
  });

  it('a create that fails after the dialog closed shows an error toast whose Open goes to the object (Retry lives there)', async () => {
    let fail!: (id: string, err: unknown) => void;
    side.createObject.mockImplementation(({ onFailed }: { onFailed: (id: string, err: unknown) => void }) => {
      fail = onFailed;
      return 'obj-1';
    });
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'details' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Quick capture' })).toBeNull());
    act(() => fail('obj-1', { message: 'down' }));
    expect(await screen.findByText('Couldn’t create “Thought”')).toBeInTheDocument();
    const opens = screen.getAllByRole('button', { name: 'Open' });
    fireEvent.click(opens[opens.length - 1]);
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/obj-1');
  });

  it('offline, Save keeps the dialog open with an inline error and the draft, and creates nothing', async () => {
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'u1');
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'details' } });
    act(() => onlineManager.setOnline(false));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    expect(await within(dialog()).findByRole('alert')).toHaveTextContent('You’re offline');
    expect(side.createObject).not.toHaveBeenCalled();
    expect(dialog()).toBeInTheDocument();
    expect(getDraft(DRAFT_KEYS.quick)).toEqual({ title: 'Thought', content: 'details' });
  });

  it('with "Capture another", the first capture landing late does not wipe the second one’s draft', async () => {
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'u1');
    const created: Array<(id: string) => void> = [];
    side.createObject.mockImplementation(({ onCreated }: { onCreated: (id: string) => void }) => {
      created.push(onCreated);
      return 'obj-1';
    });
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'First' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'one' } });
    fireEvent.click(within(dialog()).getByRole('switch', { name: 'Capture another' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(side.createObject).toHaveBeenCalledTimes(1));
    fireEvent.change(await titleField(), { target: { value: 'Second' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'two' } });
    await waitFor(() => expect(getDraft(DRAFT_KEYS.quick)).toEqual({ title: 'Second', content: 'two' }));
    act(() => created[0]('obj-1'));
    expect(getDraft(DRAFT_KEYS.quick)).toEqual({ title: 'Second', content: 'two' });
  });

  it('a capture that lands clears the draft it saved', async () => {
    sessionStorage.setItem(DRAFT_OWNER_KEY, 'u1');
    mount();
    openWithShortcut();
    fireEvent.change(await titleField(), { target: { value: 'Thought' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'Content' }), { target: { value: 'details' } });
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(side.createObject).toHaveBeenCalledTimes(1));
    expect(getDraft(DRAFT_KEYS.quick)).toBeNull();
  });

  it('Escape closes it and refocuses the Capture button', async () => {
    mount();
    const button = captureButton();
    button.focus();
    fireEvent.click(button);
    const title = await titleField();
    fireEvent.keyDown(title, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Quick capture' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(button));
  });

  it('the palette\'s "Quick capture" opens the dialog instead of navigating', async () => {
    mount();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    fireEvent.click(screen.getByRole('option', { name: /Quick capture/ }));
    await waitFor(() => expect(dialog()).toBeInTheDocument());
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    await titleField();
  });

  it('has no axe structure violations', async () => {
    mount();
    openWithShortcut();
    await titleField();
    expect(await axeViolations(dialog(), ['aria-required-children', 'aria-required-parent', 'nested-interactive', 'aria-valid-attr-value', 'aria-allowed-attr', 'aria-allowed-role', 'label', 'button-name', 'link-name', 'duplicate-id-aria'])).toEqual([]);
  });

  it('is a large sheet at ≤ 768 px, with the sheet’s own header', async () => {
    stubMatchMedia((q) => q.includes('max-width: 768px'));
    mount();
    openWithShortcut();
    expect(dialog()).toHaveClass('ui-sheet');
    expect(within(dialog()).getByRole('heading', { name: 'Quick capture' })).toBeInTheDocument();
    expect(within(dialog()).queryByText('Esc')).toBeNull();
    await titleField();
  });

  it('a form that fails to render shows an in-dialog error with Retry and Close; the shell stays', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    boom.on = true;
    mount();
    openWithShortcut();
    expect(await within(dialog()).findByText("Couldn't load quick capture")).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main navigation' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/settings');
    boom.on = false;
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Retry' }));
    expect(await titleField()).toBeInTheDocument();
  });

  it('Close in the error state closes the dialog', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    boom.on = true;
    mount();
    openWithShortcut();
    fireEvent.click(await within(dialog()).findByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Quick capture' })).toBeNull();
  });

  it('on /quick, Ctrl+Shift+Q and Capture focus the page form’s Title instead of opening a dialog', async () => {
    // Imported here: a top-level import would load the form module before the first test.
    const { default: QuickCapture } = await import('../../pages/QuickCapture');
    mount('/quick', <QuickCapture />);
    const title = await screen.findByRole('textbox', { name: 'Title' });
    title.blur();
    openWithShortcut();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(title);
    title.blur();
    fireEvent.click(captureButton());
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(title);
  });
});
