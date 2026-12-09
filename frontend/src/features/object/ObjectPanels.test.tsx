import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react';
import { ToastProvider } from '../../components/ui/Toaster';
import { MemoryRouter } from 'react-router-dom';
import Header, { HeaderActions } from './Header';
import SidePanel, { PANELS } from './SidePanel';
import LinkSearch from './LinkSearch';
import Links from './Links';
import Properties from './Properties';
import Taxonomy from './Taxonomy';
import Attachments from './Attachments';
import History from './History';
import ExportPanel from './ExportPanel';
import { TEST_OBJECT } from './testUtils';
import type { IncomingLink, VersionRow } from './types';

vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const actions = {
  togglePin: vi.fn(), pinning: false, duplicate: vi.fn(), duplicating: false, remove: vi.fn(), deleting: false,
} as never;
const noop = () => {};

describe('Header and its action row', () => {
  it('the header holds a 40 px type mark and the save state', () => {
    const { container } = render(<Header object={TEST_OBJECT} status={<span role="status">✓ Saved</span>} />);
    expect(container.querySelector('.type-mark')).toHaveClass('type-mark--40');
    expect(screen.getByRole('status')).toHaveTextContent('✓ Saved');
  });

  it('the action row: Pin, Share, Run prompt, Export, More actions', () => {
    render(
      <HeaderActions object={TEST_OBJECT} isOwner actions={actions} onShare={noop} onRunPrompt={noop} onExport={noop} onMoreExport={noop} onOpenPanel={noop} />,
    );
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent)).toEqual(
      ['Pin', 'Share', 'Run prompt', 'Export', 'More actions'],
    );
  });
});

describe('side panel tabs', () => {
  it('Connections, Properties, Files, History in that order; ArrowRight moves', () => {
    render(
      <MemoryRouter>
        <SidePanel actions={null} tabs={PANELS.map((p) => ({ ...p, panel: <p>{`${p.label} body`}</p> }))} />
      </MemoryRouter>,
    );
    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((t) => t.textContent)).toEqual(['Connections', 'Properties', 'Files', 'History']);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Properties' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('Properties body')).toBeVisible();
    expect(screen.getByText('Connections body')).not.toBeVisible();
  });
});

describe('Connections', () => {
  const incoming: IncomingLink[] = [
    { id: 'e2', from_object_id: 'o3', relationship_type: 'supports', source: { id: 'o3', title: 'Three', type: 'note' } },
    { id: 'e3', from_object_id: 'o4', relationship_type: 'references', source: { id: 'o4', title: 'Four', type: 'bookmark' } },
  ];
  const renderLinks = (over: Partial<Parameters<typeof Links>[0]> = {}) => render(
    <MemoryRouter>
      <Links isOwner canLink outgoing={[]} incoming={incoming} suggested={[]} error={null} onRetry={noop}
        links={{ addLink: vi.fn(), removeLink: vi.fn() }} prefetch={() => ({})} {...over} />
    </MemoryRouter>,
  );

  it('"Links out · N" and "Backlinks · N" list cards with the title and type', () => {
    renderLinks();
    expect(screen.getByRole('heading', { name: 'Links out · 0' })).toBeInTheDocument();
    const backlinks = screen.getByRole('region', { name: 'Backlinks · 2' });
    const cards = within(backlinks).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[1]).getByRole('link', { name: 'Four' })).toHaveAttribute('href', '/objects/o4');
    expect(cards[1]).toHaveTextContent('bookmark · references');
  });

  it('one suggested link at a time: Add links it, then the next one shows; ✕ dismisses', () => {
    const addLink = vi.fn();
    renderLinks({
      suggested: [{ id: 's1', title: 'Hybrid search', type: 'note' }, { id: 's2', title: 'RRF', type: 'note' }],
      links: { addLink, removeLink: vi.fn() },
    });
    expect(screen.getByText('Suggested link: “Hybrid search”')).toBeInTheDocument();
    expect(screen.queryByText(/RRF/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));
    expect(addLink).toHaveBeenCalledWith('s1');
    expect(screen.getByText('Suggested link: “RRF”')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss suggestion' }));
    expect(screen.queryByText(/Suggested link/)).not.toBeInTheDocument();
  });

  it('when the last suggestion goes (Add or ✕), focus moves to "+ Link to…"', () => {
    for (const name of ['Add', 'Dismiss suggestion']) {
      const { unmount } = renderLinks({
        suggested: [{ id: 's1', title: 'Hybrid search', type: 'note' }],
        search: <input aria-label="Search objects to link" />,
      });
      fireEvent.click(screen.getByRole('button', { name }));
      expect(screen.queryByText(/Suggested link/)).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Search objects to link' })).toHaveFocus();
      unmount();
    }
  });

  it('one side only (the phone sheet): links out keep the search and suggestion; backlinks have neither', () => {
    const over = { suggested: [{ id: 's1', title: 'Hybrid search', type: 'note' }], search: <input aria-label="Search objects to link" /> };
    const { unmount } = renderLinks({ ...over, side: 'out' });
    expect(screen.getByRole('heading', { name: 'Links out · 0' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Backlinks/ })).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Search objects to link' })).toBeInTheDocument();
    expect(screen.getByText('Suggested link: “Hybrid search”')).toBeInTheDocument();
    unmount();
    renderLinks({ ...over, side: 'in' });
    expect(screen.getByRole('heading', { name: 'Backlinks · 2' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Links out/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/Suggested link/)).not.toBeInTheDocument();
  });

  it('"+ Link to…" is a combobox of the search results, already linked ones left out', () => {
    const addLink = vi.fn();
    const setQuery = vi.fn();
    const results = [{ id: 'o2', title: 'Budget', type: 'note' }, { id: 'o3', title: 'Roadmap', type: 'note' }];
    render(<LinkSearch links={{ addLink, search: { query: 'b', setQuery, results } } as never} outgoingLinks={[{ id: 'l1', to_object_id: 'o3' } as never]} />);
    const input = screen.getByRole('combobox', { name: 'Search objects to link' });
    expect(input).toHaveAttribute('placeholder', '+ Link to…');
    fireEvent.change(input, { target: { value: 'b' } });
    expect(setQuery).toHaveBeenLastCalledWith('b');
    const options = within(screen.getByRole('listbox')).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Budgetnote']);
    fireEvent.mouseDown(options[0]);
    expect(addLink).toHaveBeenCalledWith('o2');
  });

  it('says when nothing matches', () => {
    render(<LinkSearch links={{ addLink: vi.fn(), search: { query: 'zz', setQuery: vi.fn(), results: [] } } as never} outgoingLinks={[]} />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Search objects to link' }), { target: { value: 'zz' } });
    expect(screen.getByText('No objects found')).toBeInTheDocument();
  });
});

describe('Properties', () => {
  it('Status and Type are selects; Source stays hidden until "+ Add property" → Source', () => {
    const onChange = vi.fn();
    render(<Properties object={TEST_OBJECT} initial={TEST_OBJECT} isOwner onChange={onChange} />);
    // Under the page's h1, a panel section is an h2: no skipped level.
    expect(screen.getByRole('heading', { level: 2, name: 'Note properties' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('active');
    expect(screen.getByRole('combobox', { name: 'Type' })).toHaveValue('note');
    expect(screen.queryByRole('textbox', { name: 'Source' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+ Add property' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Source' }));
    const source = screen.getByRole('textbox', { name: 'Source' });
    expect(source).toHaveFocus();
    fireEvent.change(source, { target: { value: 'docs/plan.md' } });
    expect(onChange).toHaveBeenLastCalledWith({ source: 'docs/plan.md' });
  });

  it('a set due date shows with the timezone helper; set fields are not offered again', () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Africa/Accra' } as Intl.ResolvedDateTimeFormatOptions);
    render(<Properties object={TEST_OBJECT} initial={{ ...TEST_OBJECT, due_at: '2026-10-16T17:00:00Z' }} isOwner onChange={noop} />);
    expect(screen.getByLabelText('Due')).toHaveAccessibleDescription('Africa/Accra (your timezone)');
    fireEvent.click(screen.getByRole('button', { name: '+ Add property' }));
    expect(screen.getAllByRole('menuitem').map((i) => i.textContent)).toEqual(['Reminder', 'Source', 'Cover URL']);
  });

  it.each([
    // The chips beside it use the profile zone: when this device is elsewhere, say so.
    ['Europe/Berlin', 'Africa/Accra (this device)'],
    ['Africa/Accra', 'Africa/Accra (your timezone)'],
    [null, 'Africa/Accra (your timezone)'],
  ])('with the profile zone %s, the helper reads "%s"', (profileTimeZone, helper) => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Africa/Accra' } as Intl.ResolvedDateTimeFormatOptions);
    render(<Properties object={TEST_OBJECT} initial={{ ...TEST_OBJECT, remind_at: '2026-10-16T17:00:00Z' }} isOwner onChange={noop} profileTimeZone={profileTimeZone} />);
    expect(screen.getByLabelText('Reminder')).toHaveAccessibleDescription(helper);
  });
});

describe('Taxonomy chips and pickers', () => {
  const base = {
    isOwner: true,
    objectDomains: [{ id: 'd1', name: 'Work' }],
    objectTags: [{ id: 't1', name: 'ai' }],
    availableDomains: [],
    availableTags: [],
    suggestedTags: [],
    panelErrors: {},
    retryPanel: vi.fn(),
  };

  it('names each chip remove after its item', () => {
    const removeDomain = vi.fn();
    const removeTag = vi.fn();
    render(<dl><Taxonomy {...base} actions={{ addDomain: vi.fn(), addTag: vi.fn(), removeDomain, removeTag }} /></dl>);
    fireEvent.click(screen.getByRole('button', { name: 'Remove domain Work' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag ai' }));
    expect(removeDomain).toHaveBeenCalledWith('d1');
    expect(removeTag).toHaveBeenCalledWith('t1');
  });

  it('keeps the picker mounted after the last option is added; rows are labelled Domain and Tags', () => {
    render(<dl><Taxonomy {...base} actions={{ addDomain: vi.fn(), addTag: vi.fn(), removeDomain: vi.fn(), removeTag: vi.fn() }} /></dl>);
    const domains = screen.getByRole('combobox', { name: 'Add domain' });
    expect(domains).toBeEnabled();
    expect(screen.getByRole('combobox', { name: 'Add tag' })).toBeEnabled();
    fireEvent.keyDown(domains, { key: 'ArrowDown' });
    expect(screen.getByText('No more domains to add')).toBeInTheDocument();
    expect(screen.getAllByRole('term').map((t) => t.textContent)).toEqual(['Domain', 'Tags']);
  });
});

describe('Taxonomy suggested tags', () => {
  it('a suggested tag is an AI chip whose Add adds the tag', () => {
    const addTag = vi.fn();
    const { container } = render(
      <dl>
        <Taxonomy isOwner objectDomains={[]} objectTags={[]} availableDomains={[]} availableTags={[]} panelErrors={{}} retryPanel={noop}
          suggestedTags={[{ tag_id: 't9', tag_name: 'search', usage_count: 3 }]}
          actions={{ addDomain: vi.fn(), removeDomain: vi.fn(), addTag, removeTag: vi.fn() }} />
      </dl>,
    );
    expect(container.querySelector('.ui-chip--ai')).toHaveTextContent('search');
    fireEvent.click(screen.getByRole('button', { name: 'Add tag search' }));
    expect(addTag).toHaveBeenCalledWith('t9');
  });
});

describe('Files', () => {
  const FILE = { id: 'f1', filename: 'benchmark.pdf', mime_type: 'application/pdf', size_bytes: 2202010 };
  const make = (over = {}) => ({
    uploads: [
      { key: 'u1', name: 'notes.docx', size: 1000, error: null },
      { key: 'u2', name: 'huge.csv', size: 41943040, error: 'Too large (40 MB). Max is 50 MB.' },
    ],
    attach: vi.fn(), dismissUpload: vi.fn(), download: vi.fn(), detach: vi.fn(), ...over,
  });

  it('rows: extension tile, name, size; an upload shows a progress bar; an error row is an alert', () => {
    const attachments = make();
    render(<Attachments isOwner files={[FILE]} error={null} onRetry={noop} attachments={attachments as never} />);
    const row = screen.getByText('benchmark.pdf').closest('li')!;
    expect(row).toHaveTextContent('PDF');
    expect(row).toHaveTextContent('2.1 MB');
    expect(screen.getByRole('progressbar', { name: 'Uploading notes.docx' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Too large (40 MB). Max is 50 MB.');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss huge.csv' }));
    expect(attachments.dismissUpload).toHaveBeenCalledWith('u2');
    fireEvent.click(screen.getByRole('button', { name: 'Download benchmark.pdf' }));
    expect(attachments.download).toHaveBeenCalledWith(FILE);
  });

  it('after Remove, focus goes to the next row, else the previous one, else the file input', async () => {
    const OTHER = { ...FILE, id: 'f2', filename: 'notes.txt' };
    const attachments = make({ uploads: [] });
    const view = (files: typeof FILE[]) => <Attachments isOwner files={files} error={null} onRetry={noop} attachments={attachments as never} />;
    const remove = async (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: `Remove ${name}` }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
      await act(async () => {}); // the dialog's focus restore runs in a microtask
    };
    const { rerender } = render(view([FILE, OTHER]));
    await remove('benchmark.pdf');
    rerender(view([OTHER]));
    expect(screen.getByRole('button', { name: 'Download notes.txt' })).toHaveFocus();
    await remove('notes.txt');
    rerender(view([]));
    expect(document.activeElement).toBe(document.querySelector('input[type="file"]'));
  });

  it('Remove asks first; dropping files attaches them', () => {
    const attachments = make({ uploads: [] });
    render(<Attachments isOwner files={[FILE]} error={null} onRetry={noop} attachments={attachments as never} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove benchmark.pdf' }));
    expect(attachments.detach).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Remove “benchmark.pdf”?' })).getByRole('button', { name: 'Remove' }));
    expect(attachments.detach).toHaveBeenCalledWith('f1');
    const file = new File(['x'], 'a.txt', { type: 'text/plain' });
    fireEvent.drop(screen.getByText(/Drop files or/).closest('.object-files-drop')!, { dataTransfer: { files: [file] } });
    expect(attachments.attach).toHaveBeenCalledWith([file]);
  });
});

describe('History', () => {
  const versions: VersionRow[] = [3, 2, 1].map((n) => ({ id: `v${n}`, version: n, title: `T${n}`, created_at: '2026-10-01T00:00:00Z', edited_by: 'owner', content: `text ${n}` }));
  const props = {
    versions, versionsError: null, onRetryVersions: noop, promptRuns: [], promptTemplates: [], runsError: null, onRetryRuns: noop,
    restoringVersion: null, saveVersion: noop, savingVersion: false, userId: 'owner', isOwner: true, canEdit: true,
  };

  it('rows with author; the selected row offers "Restore version N" and "Copy text"', async () => {
    const restoreVersion = vi.fn();
    const { container } = render(<History {...props} restoreVersion={restoreVersion} />);
    expect(container.querySelector('#version-history')).toHaveTextContent('Version history');
    expect(screen.getByRole('button', { name: /^Version 3/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Version 3/ })).toHaveTextContent(/You ·/);
    fireEvent.click(screen.getByRole('button', { name: 'Restore version 3' }));
    expect(restoreVersion).toHaveBeenCalledWith(versions[0]);
    fireEvent.click(screen.getByRole('button', { name: /^Version 2/ }));
    expect(screen.queryByRole('button', { name: 'Restore version 3' })).not.toBeInTheDocument();
    const writeText = vi.fn(() => Promise.resolve());
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: { writeText } } }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('text 2'));
  });

  it('Copy text without a clipboard (insecure context) says "Copy failed"', async () => {
    vi.stubGlobal('navigator', Object.create(navigator, { clipboard: { value: undefined } }));
    render(<ToastProvider><History {...props} restoreVersion={noop} /></ToastProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Copy text' }));
    expect(await screen.findByText('Copy failed')).toBeInTheDocument();
  });
});

describe('the export options', () => {
  it('"More export options" is a dialog with format, template and include', () => {
    const exportState = {
      show: true, format: 'md', setFormat: vi.fn(), template: 'raw', setTemplate: vi.fn(), applyTemplate: vi.fn(), run: vi.fn(), setShow: vi.fn(), setInclude: vi.fn(),
      include: { content: true, summary: false, key_points: false, tags: false, domains: false, links: false },
    } as never;
    render(<ExportPanel exportState={exportState} />);
    const exp = screen.getByRole('dialog', { name: 'Export object' });
    expect(within(exp).getByLabelText('Format')).toBeInTheDocument();
    expect(within(exp).getByLabelText('Template')).toBeInTheDocument();
    expect(within(exp).getByRole('group', { name: 'Include' })).toBeInTheDocument();
    fireEvent.click(within(exp).getByRole('button', { name: 'Export' }));
    expect((exportState as { run: ReturnType<typeof vi.fn> }).run).toHaveBeenCalledTimes(1);
  });
});
