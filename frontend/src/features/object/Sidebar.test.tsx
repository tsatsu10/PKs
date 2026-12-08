import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Taxonomy from './Taxonomy';
import Links from './Links';
import LinkSearch from './LinkSearch';
import History from './History';
import { HeaderActions } from './Header';
import { TEST_OBJECT } from './testUtils';
import type { OutgoingLink, IncomingLink, VersionRow } from './types';

// useNotifyError imports reportError, which builds the real Supabase client (CI has no env).
vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));

const noopActions = { addDomain: vi.fn(), removeDomain: vi.fn(), addTag: vi.fn(), removeTag: vi.fn() };
const prefetch = (id: string) => ({ 'data-prefetch': id });

describe('Taxonomy', () => {
  const base = {
    objectDomains: [{ id: 'd1', name: 'Work' }],
    objectTags: [{ id: 't1', name: 'ai' }],
    availableDomains: [{ id: 'd2', name: 'Home' }],
    availableTags: [{ id: 't2', name: 'ml' }],
    suggestedTags: [],
    panelErrors: {},
    retryPanel: vi.fn(),
    actions: noopActions,
  };

  it('non-owner sees chips without remove buttons or add selects', () => {
    const { container } = render(<Taxonomy {...base} isOwner={false} />);
    expect(screen.getByText('Work')).toBeInTheDocument();
    expect(screen.getByText('ai')).toBeInTheDocument();
    expect(container.querySelector('button[aria-label^="Remove"]')).toBeNull();
    expect(screen.queryByRole('option', { name: '+ Add tag' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('adds a domain only on Enter, not on arrow', () => {
    const addDomain = vi.fn();
    render(
      <Taxonomy {...base} isOwner availableDomains={[{ id: 'd2', name: 'Home' }, { id: 'd3', name: 'Health' }]}
        actions={{ ...noopActions, addDomain }} />,
    );
    const input = screen.getByRole('combobox', { name: 'Add domain' });
    expect(input).toHaveAttribute('placeholder', 'Add domain…');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(addDomain).not.toHaveBeenCalled();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(addDomain).toHaveBeenCalledTimes(1);
    expect(addDomain).toHaveBeenCalledWith('d3');
  });

  it('adds a tag on option click', () => {
    const addTag = vi.fn();
    render(<Taxonomy {...base} isOwner actions={{ ...noopActions, addTag }} />);
    const input = screen.getByRole('combobox', { name: 'Add tag' });
    fireEvent.change(input, { target: { value: 'm' } });
    fireEvent.mouseDown(screen.getByRole('option', { name: 'ml' }));
    expect(addTag).toHaveBeenCalledWith('t2');
  });

  it('a panel error shows QueryError with Retry calling retryPanel("tags")', () => {
    const retryPanel = vi.fn();
    render(<Taxonomy {...base} isOwner panelErrors={{ tags: new Error('x') }} retryPanel={retryPanel} />);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(retryPanel).toHaveBeenCalledWith('tags');
  });
});

describe('Links', () => {
  const outgoing: OutgoingLink[] = [{ id: 'e1', to_object_id: 'o2', relationship_type: 'references', target: { id: 'o2', title: 'Two', type: 'note' } }];
  const incoming: IncomingLink[] = [{ id: 'e2', from_object_id: 'o3', relationship_type: 'supports', source: { id: 'o3', title: 'Three', type: 'note' } }];

  it('outgoing and incoming links render with prefetch props and owner remove buttons', () => {
    const removeLink = vi.fn();
    render(
      <MemoryRouter>
        <Links isOwner canLink outgoing={outgoing} incoming={incoming} suggested={[]} error={null}
          onRetry={vi.fn()} links={{ addLink: vi.fn(), removeLink }} prefetch={prefetch} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Two' })).toHaveAttribute('data-prefetch', 'o2');
    expect(screen.getByRole('link', { name: 'Three' })).toHaveAttribute('href', '/objects/o3');
    expect(screen.getByRole('button', { name: 'Remove link to Two' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Remove link to Three' }));
    expect(removeLink).toHaveBeenCalledWith('e2', false);
  });

  it('links to whatever the server search finds (no 50-object list): Enter on the option adds it', () => {
    const addLink = vi.fn();
    const links = { addLink, search: { query: 'Target 60', setQuery: vi.fn(), results: [{ id: 't60', title: 'Target 60', type: 'note' }] } } as never;
    render(<LinkSearch links={links} outgoingLinks={[]} />);
    const input = screen.getByRole('combobox', { name: 'Search objects to link' });
    fireEvent.change(input, { target: { value: 'Target 60' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(addLink).toHaveBeenCalledWith('t60');
  });
});

describe('History', () => {
  const versions: VersionRow[] = Array.from({ length: 12 }, (_, i) => ({ id: `v${i}`, version: 12 - i, title: `T${i}`, created_at: '2026-10-01T00:00:00Z' }));
  const base = {
    versions, versionsError: null, onRetryVersions: vi.fn(), promptRuns: [], promptTemplates: [], runsError: null, onRetryRuns: vi.fn(),
    restoreVersion: vi.fn(), restoringVersion: null, saveVersion: vi.fn(), savingVersion: false, userId: 'owner',
  };

  it('others see at most 10 versions and no Restore or Save version', () => {
    const { container } = render(<History {...base} isOwner={false} canEdit={false} />);
    const list = container.querySelector('#version-history ul') as HTMLElement;
    expect(within(list).getAllByRole('listitem')).toHaveLength(10);
    expect(screen.queryByRole('button', { name: /^Restore/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save version' })).not.toBeInTheDocument();
  });

  it('the owner sees every version, Save version and the recent runs', () => {
    const saveVersion = vi.fn();
    const { container } = render(<History {...base} isOwner canEdit saveVersion={saveVersion} />);
    expect(within(container.querySelector('#version-history ul') as HTMLElement).getAllByRole('listitem')).toHaveLength(12);
    fireEvent.click(screen.getByRole('button', { name: 'Save version' }));
    expect(saveVersion).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { name: 'Recent runs' })).toBeInTheDocument();
    expect(screen.getByText('No runs yet.')).toBeInTheDocument();
  });
});

describe('Action row', () => {
  const makeActions = (over = {}) => ({ togglePin: vi.fn(), pinning: false, duplicate: vi.fn(), duplicating: false, remove: vi.fn(), deleting: false, ...over });
  const props = {
    object: TEST_OBJECT, isOwner: true, onShare: vi.fn(), onRunPrompt: vi.fn(), onExport: vi.fn(), onMoreExport: vi.fn(), onOpenPanel: vi.fn(),
  };
  const open = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

  it('the ⋯ menu has Duplicate, Version history (H), Files (F), then "Move to Trash" last as the danger item', () => {
    const actions = makeActions();
    const onOpenPanel = vi.fn();
    render(<HeaderActions {...props} actions={actions as never} onOpenPanel={onOpenPanel} />);
    open('More actions');
    const items = screen.getAllByRole('menuitem');
    expect(items.map((i) => i.textContent?.replace(/[HF]$/, ''))).toEqual(['Duplicate', 'Version history', 'Files', 'Move to Trash']);
    expect(screen.getByRole('menuitem', { name: 'Version history' })).toHaveAttribute('aria-keyshortcuts', 'H');
    const last = items[items.length - 1];
    expect(last).toHaveClass('ui-menu-item--danger');
    expect(last.previousElementSibling).toHaveAttribute('role', 'separator');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Duplicate' }));
    expect(actions.duplicate).toHaveBeenCalledTimes(1);
    open('More actions');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'h' });
    expect(onOpenPanel).toHaveBeenLastCalledWith('history');
    open('More actions');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Files' }));
    expect(onOpenPanel).toHaveBeenLastCalledWith('files');
    open('More actions');
    fireEvent.click(screen.getByRole('menuitem', { name: 'Move to Trash' }));
    expect(actions.remove).toHaveBeenCalledTimes(1);
  });

  it('Export offers six formats, then "More export options…"', () => {
    const onExport = vi.fn();
    const onMoreExport = vi.fn();
    render(<HeaderActions {...props} actions={makeActions() as never} onExport={onExport} onMoreExport={onMoreExport} />);
    open('Export');
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(
      ['Markdown', 'HTML', 'PDF (print)', 'Word', 'JSON', 'Text', 'More export options…'],
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Word' }));
    expect(onExport).toHaveBeenCalledWith('docx');
    open('Export');
    fireEvent.click(screen.getByRole('menuitem', { name: 'More export options…' }));
    expect(onMoreExport).toHaveBeenCalledTimes(1);
  });

  it('Pin is a toggle: aria-pressed follows the object', () => {
    const actions = makeActions();
    const { rerender } = render(<HeaderActions {...props} actions={actions as never} />);
    expect(screen.getByRole('button', { name: 'Pin' })).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(screen.getByRole('button', { name: 'Pin' }));
    expect(actions.togglePin).toHaveBeenCalledTimes(1);
    rerender(<HeaderActions {...props} object={{ ...TEST_OBJECT, is_pinned: true }} actions={actions as never} />);
    expect(screen.getByRole('button', { name: 'Pin' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('"Run prompt" is the primary action, also Ctrl+Shift+R', () => {
    const onRunPrompt = vi.fn();
    render(<HeaderActions {...props} actions={makeActions() as never} onRunPrompt={onRunPrompt} />);
    const run = screen.getByRole('button', { name: 'Run prompt' });
    expect(run).toHaveClass('ui-button--primary');
    expect(run).toHaveAttribute('aria-keyshortcuts', 'Control+Shift+R');
    fireEvent.click(run);
    expect(onRunPrompt).toHaveBeenCalledTimes(1);
  });

  it('others get Export and ⋯ with the tabs only', () => {
    render(<HeaderActions {...props} isOwner={false} actions={makeActions() as never} />);
    for (const name of ['Pin', 'Share', 'Run prompt']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    open('More actions');
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent?.replace(/[HF]$/, ''))).toEqual(['Version history', 'Files']);
  });
});
