import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderWithClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('../../../data/objects', () => ({ invalidateObjectLists: async () => {} }));

import ImportWizardSection from './ImportWizardSection';

const MD = '## First\nOne\n\n## Second\nTwo\n\n## Third\nThree';

beforeEach(() => {
  sb.current!.calls.length = 0;
  sb.current!.respond = () => ({ data: null, error: null });
});

const renderSection = () => renderWithClient(<ToastProvider><MemoryRouter><ImportWizardSection /></MemoryRouter></ToastProvider>);
const next = () => screen.getByRole('button', { name: 'Next' });
const currentStep = () => screen.getByRole('list', { name: 'Import steps' }).querySelector('[aria-current="step"]');

async function toPreview() {
  renderSection();
  fireEvent.click(screen.getByRole('radio', { name: 'Markdown' }));
  fireEvent.click(next());
  fireEvent.change(screen.getByRole('textbox', { name: 'Paste text' }), { target: { value: MD } });
  fireEvent.click(next());
  await screen.findByText('3 notes found');
}

describe('ImportWizardSection', () => {
  it('shows the four steps with the current one marked', () => {
    renderSection();
    const steps = within(screen.getByRole('list', { name: 'Import steps' })).getAllByRole('listitem');
    expect(steps.map((s) => s.textContent)).toEqual([expect.stringContaining('Source'), expect.stringContaining('Upload'), expect.stringContaining('Preview'), expect.stringContaining('Import')]);
    expect(currentStep()).toHaveTextContent('Source');
  });

  it('Next is disabled until the source and then the content are set', () => {
    renderSection();
    expect(next()).toBeDisabled();
    fireEvent.click(screen.getByRole('radio', { name: 'CSV' }));
    expect(next()).toBeEnabled();
    fireEvent.click(next());
    expect(currentStep()).toHaveTextContent('Upload');
    expect(next()).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Paste text' }), { target: { value: '   ' } });
    expect(next()).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Paste text' }), { target: { value: 'title,content\nA,B' } });
    expect(next()).toBeEnabled();
  });

  it('the file picker is a real button a keyboard user can reach', () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'Markdown' }));
    fireEvent.click(next());
    expect(screen.getByRole('button', { name: 'Choose file' })).toBeInTheDocument();
  });

  it('Preview says "3 notes found" and lists the titles in a table', async () => {
    await toPreview();
    expect(currentStep()).toHaveTextContent('Preview');
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getAllByRole('cell')[0].textContent)).toEqual(['First', 'Second', 'Third']);
  });

  it('Preview shows only the first 10 titles', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'Markdown' }));
    fireEvent.click(next());
    const many = Array.from({ length: 12 }, (_, i) => `## Note ${i + 1}\nBody`).join('\n\n');
    fireEvent.change(screen.getByRole('textbox', { name: 'Paste text' }), { target: { value: many } });
    fireEvent.click(next());
    expect(await screen.findByText('12 notes found')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(11);
  });

  it('nothing to import stays on Upload with the error', async () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'CSV' }));
    fireEvent.click(next());
    fireEvent.change(screen.getByRole('textbox', { name: 'Paste text' }), { target: { value: 'foo,bar\n1,2' } });
    fireEvent.click(next());
    expect(await screen.findByText(/^No items to import\./)).toHaveAttribute('role', 'alert');
    expect(currentStep()).toHaveTextContent('Upload');
  });

  it('a file that cannot be read stays on Upload with an error', async () => {
    const { container } = renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'Markdown' }));
    fireEvent.click(next());
    const file = new File(['## A\nB'], 'notes.md', { type: 'text/markdown' });
    Object.defineProperty(file, 'text', { value: () => Promise.reject(new DOMException('gone', 'NotReadableError')) });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    fireEvent.click(next());
    expect(await screen.findByText('Could not read the file')).toHaveAttribute('role', 'alert');
    expect(currentStep()).toHaveTextContent('Upload');
  });

  it('Back keeps the content', async () => {
    await toPreview();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(currentStep()).toHaveTextContent('Upload');
    expect(screen.getByRole('textbox', { name: 'Paste text' })).toHaveValue(MD);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('radio', { name: 'Markdown' })).toBeChecked();
  });

  it('Import inserts the 3 items, then shows a summary', async () => {
    await toPreview();
    fireEvent.click(screen.getByRole('button', { name: 'Import 3 notes' }));
    await waitFor(() => {
      const ins = sb.current!.calls.find((c) => c.table === 'knowledge_objects' && c.ops.some(([m]) => m === 'insert'));
      const inserted = ins?.ops[0][1][0] as Array<{ title: string; content: string; type: string; user_id: string }>;
      expect(inserted.map((r) => [r.title, r.content, r.type, r.user_id])).toEqual([
        ['First', 'One', 'note', 'u1'], ['Second', 'Two', 'note', 'u1'], ['Third', 'Three', 'note', 'u1'],
      ]);
    });
    expect(await screen.findByText('Created 3 of 3 notes.')).toBeInTheDocument();
    expect(currentStep()).toHaveTextContent('Import');
    expect(screen.getByRole('link', { name: 'Go to All objects' })).toHaveAttribute('href', '/objects');
  });
});
