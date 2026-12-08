import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';

vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
const list = vi.hoisted(() => ({ data: [] }));
vi.mock('../data/prompts', () => ({
  usePromptsList: () => ({ data: list.data, isPending: false, error: null, refetch: () => {} }),
  invalidatePrompts: () => {},
}));

const search = vi.hoisted(() => ({ payloads: [] }));
vi.mock('../data/objects', () => ({
  useSearchResults: (payload) => {
    search.payloads.push(payload);
    return {
      data: { pages: [[
        { id: 'o1', title: 'Alpha note', type: 'note' },
        { id: 'o2', title: 'Beta decision', type: 'decision' },
        { id: 'o3', title: 'Gamma note', type: 'note' },
      ]] },
      isPending: false,
      error: null,
    };
  },
}));

import PromptBank from './PromptBank';

function Where() {
  const { pathname, search: qs } = useLocation();
  return <output data-testid="where">{`${pathname}${qs}`}</output>;
}

const PROMPTS = [
  { id: 'p1', name: 'Executive summary', description: 'For leadership', applies_to_types: [], tags: ['writing'], prompt_text: 'Summarise this.' },
  { id: 'p2', name: 'Action items', description: '', applies_to_types: ['note'], tags: [], prompt_text: 'List actions.' },
];

function renderPage() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider><MemoryRouter initialEntries={['/prompts']}><PromptBank /><Where /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  list.data = PROMPTS;
  Object.assign(navigator, { clipboard: { writeText: vi.fn(async () => {}) } });
});

const optionTitle = (o) => o.querySelector('.ui-combobox-option-label').textContent;
const openFirst = () => fireEvent.click(screen.getByRole('button', { name: /^Executive summary/ }));

describe('PromptBank', () => {
  it('has one h1 and no nested interactive cards', () => {
    const { container } = renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Prompts' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.querySelector('[role="button"]')).toBeNull();
    for (const button of container.querySelectorAll('button')) {
      expect(button.querySelector('button, a, input')).toBeNull();
    }
  });

  it('a category chip filters the cards', () => {
    renderPage();
    const categories = screen.getByRole('group', { name: 'Filter by category' });
    expect(screen.getByRole('button', { name: /^Action items/ })).toBeInTheDocument();
    fireEvent.click(within(categories).getByRole('button', { name: 'writing' }));
    expect(within(categories).getByRole('button', { name: 'writing' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Executive summary/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Action items/ })).not.toBeInTheDocument();
    fireEvent.click(within(categories).getByRole('button', { name: 'All' }));
    expect(screen.getByRole('button', { name: /^Action items/ })).toBeInTheDocument();
  });

  it('a second click on the active category chip clears the filter', () => {
    renderPage();
    const writing = () => within(screen.getByRole('group', { name: 'Filter by category' })).getByRole('button', { name: 'writing' });
    fireEvent.click(writing());
    expect(screen.queryByRole('button', { name: /^Action items/ })).not.toBeInTheDocument();
    fireEvent.click(writing());
    expect(writing()).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: /^Action items/ })).toBeInTheDocument();
  });

  it('opens a card in the editor dialog and runs actions from their own buttons', () => {
    renderPage();
    const row = screen.getByRole('button', { name: /^Executive summary/ }).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Copy prompt' }));
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('Summarise this.');
    expect(screen.queryByRole('dialog', { name: 'Edit prompt' })).not.toBeInTheDocument();
    openFirst();
    const editor = screen.getByRole('dialog', { name: 'Edit prompt' });
    expect(within(editor).getByLabelText('Name')).toHaveValue('Executive summary');
  });

  it('Copy prompt says "Copied", as Snippets does', async () => {
    renderPage();
    const row = screen.getByRole('button', { name: /^Executive summary/ }).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Copy prompt' }));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
  });

  it('asks before discarding edits', () => {
    renderPage();
    openFirst();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Exec summary v2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const confirm = screen.getByRole('dialog', { name: 'Discard your changes?' });
    expect(screen.getByRole('dialog', { name: 'Edit prompt' })).toBeInTheDocument();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.queryByRole('dialog', { name: 'Discard your changes?' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Exec summary v2');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('dialog', { name: 'Edit prompt' })).not.toBeInTheDocument();
  });

  it('asks before Escape drops unsaved edits', () => {
    renderPage();
    openFirst();
    const name = screen.getByLabelText('Name');
    fireEvent.change(name, { target: { value: 'Changed' } });
    fireEvent.keyDown(name, { key: 'Escape' });
    expect(screen.getByRole('dialog', { name: 'Discard your changes?' })).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Edit prompt' })).toBeInTheDocument();
  });

  it('closes at once when nothing changed', () => {
    renderPage();
    openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('confirms a delete in a dialog', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Executive summary' }));
    const confirm = screen.getByRole('dialog', { name: 'Delete this prompt?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows categories as chips with named remove buttons', () => {
    renderPage();
    openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Remove category writing' }));
    expect(screen.queryByRole('button', { name: 'Remove category writing' })).not.toBeInTheDocument();
  });

  it('offers a first prompt when there are none', () => {
    list.data = [];
    renderPage();
    expect(screen.getByText('No prompts yet')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save your first prompt' }));
    expect(screen.getByRole('dialog', { name: 'New prompt' })).toBeInTheDocument();
  });

  it('"Use on…" picks an object and opens it with the prompt ready to run', () => {
    renderPage();
    const row = screen.getByRole('button', { name: /^Executive summary/ }).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Use on…' }));
    const picker = screen.getByRole('dialog', { name: 'Use “Executive summary” on…' });
    const input = within(picker).getByRole('combobox', { name: 'Object' });
    fireEvent.click(input);
    expect(within(picker).getAllByRole('option').map(optionTitle)).toEqual(['Alpha note', 'Beta decision', 'Gamma note']);
    fireEvent.mouseDown(within(picker).getByRole('option', { name: /Alpha note/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/objects/o1?runPrompt=p1');
    expect(sessionStorage.length).toBe(0);
  });

  it('"Use on…" offers only the types a prompt applies to', () => {
    renderPage();
    const row = screen.getByRole('button', { name: /^Action items/ }).closest('li');
    fireEvent.click(within(row).getByRole('button', { name: 'Use on…' }));
    const picker = screen.getByRole('dialog', { name: 'Use “Action items” on…' });
    fireEvent.click(within(picker).getByRole('combobox', { name: 'Object' }));
    const options = within(picker).getAllByRole('option').map(optionTitle);
    expect(options).toEqual(['Alpha note', 'Gamma note']);
    expect(search.payloads.at(-1)).toMatchObject({ type_filter: 'note' });
  });
});
