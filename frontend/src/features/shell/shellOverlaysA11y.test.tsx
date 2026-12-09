import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../test/queryTestUtils';
import { stubMatchMedia } from '../../test/matchMedia';
import { ToastProvider } from '../../components/ui/Toaster';
import type { mockSupabase } from '../../test/supabaseMock';
import { axeWcagViolations } from '../../test/axe';

// The e2e axe pass (A11Y_STRICT) per shell overlay, in jsdom: the real shell, the real BlockNote
// editor in quick capture, the real notification centre. Contrast and layout stay with Playwright.
const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof mockSupabase> }));
vi.mock('../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', email: 'me@example.com' }, logout: () => {} }) }));
vi.mock('../../context/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark', resolvedTheme: 'dark', setTheme: () => {} }) }));
vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));

import AppLayout from './AppLayout';

let root: HTMLDivElement;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
  Element.prototype.scrollIntoView = () => {};
  sessionStorage.clear();
  sb.current!.respond = () => ({ data: [], error: null, count: 0 });
});
afterEach(() => {
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

const mount = (path = '/trash') => renderWithClient(
  <ToastProvider>
    <MemoryRouter initialEntries={[path]}>
      <AppLayout><h1>Trash</h1><p>Nothing here.</p></AppLayout>
    </MemoryRouter>
  </ToastProvider>,
);
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 50)); });

describe('shell overlays pass the e2e axe rules (serious/critical, no contrast)', () => {
  it('the page alone', async () => {
    stubMatchMedia(() => false);
    mount();
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('command palette', async () => {
    stubMatchMedia(() => false);
    mount();
    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
    await screen.findByRole('dialog', { name: 'Command palette' });
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('quick capture, with the real editor', { timeout: 20_000 }, async () => {
    stubMatchMedia(() => false);
    mount();
    fireEvent.keyDown(document.body, { key: 'Q', ctrlKey: true, shiftKey: true });
    await screen.findByRole('textbox', { name: 'Title' }, { timeout: 10_000 });
    expect(await screen.findByRole('textbox', { name: 'Content' }, { timeout: 10_000 })).toBeInTheDocument();
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('notifications', async () => {
    stubMatchMedia(() => false);
    mount();
    fireEvent.click(await screen.findByRole('button', { name: /^Notifications/ }));
    await screen.findByRole('dialog', { name: 'Notifications' });
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('keyboard shortcuts', async () => {
    stubMatchMedia(() => false);
    mount();
    fireEvent.keyDown(document.body, { key: '?', shiftKey: true });
    await screen.findByRole('dialog', { name: 'Keyboard shortcuts' });
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('mobile tab root: tab bar, Search circle and capture bar', async () => {
    stubMatchMedia((q) => q.includes('max-width'));
    mount('/');
    await screen.findByRole('navigation', { name: 'Tabs' });
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });

  it('mobile pushed page: back pill', async () => {
    stubMatchMedia((q) => q.includes('max-width'));
    mount();
    await screen.findByRole('link', { name: 'Back to You' });
    await settle();
    expect(await axeWcagViolations(document.body)).toEqual([]);
  });
});
