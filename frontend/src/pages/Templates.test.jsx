import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { createTestQueryClient } from '../test/queryTestUtils';
import { ToastProvider } from '../components/ui/Toaster';
import { stubMatchMedia } from '../test/matchMedia';

vi.mock('../lib/supabase', async () => {
  const { mockSupabase } = await import('../test/supabaseMock');
  return { supabase: mockSupabase().client };
});
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));
const list = vi.hoisted(() => ({ data: [] }));
vi.mock('../data/templates', () => ({
  useTemplatesList: () => ({ data: list.data, isPending: false, error: null, refetch: () => {} }),
  invalidateTemplates: () => {},
}));

import Templates from './Templates';

const schema = {
  titleField: 'title',
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true },
    { key: 'state', label: 'State', type: 'select', required: false, options: ['Draft', 'Done'] },
  ],
};
const TEMPLATES = [
  { id: 't1', name: 'Meeting note', description: 'For meetings', schema },
  { id: 't2', name: 'Report', description: '', schema },
];

function renderPage() {
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <ToastProvider><MemoryRouter><Templates /></MemoryRouter></ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => { list.data = TEMPLATES; });

const openFirst = () => fireEvent.click(screen.getByRole('button', { name: /^Meeting note/ }));

describe('Templates', () => {
  it('has one h1 and no nested interactive rows', () => {
    const { container } = renderPage();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(container.querySelector('[role="button"]')).toBeNull();
    for (const el of container.querySelectorAll('button, a')) {
      expect(el.querySelector('button, a, input')).toBeNull();
    }
  });

  it('lists each template with its field count', () => {
    renderPage();
    const row = screen.getByRole('button', { name: /^Meeting note/ });
    expect(row).toHaveTextContent('2 fields');
    expect(row).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Select a template to edit, or create a new one.')).toBeInTheDocument();
  });

  it('selecting one shows its fields: label, type and required', () => {
    renderPage();
    openFirst();
    expect(screen.getByRole('heading', { level: 2, name: 'Meeting note' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Meeting note/ })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByLabelText('Name')).toHaveValue('Meeting note');
    const rows = within(screen.getByRole('list', { name: 'Fields' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByLabelText('Label for field 1')).toHaveValue('Title');
    expect(within(rows[0]).getByRole('combobox', { name: 'Type for field 1' })).toHaveValue('text');
    expect(within(rows[0]).getByRole('checkbox', { name: 'Required for field 1' })).toBeChecked();
    expect(within(rows[1]).getByRole('combobox', { name: 'Type for field 2' })).toHaveValue('select');
    const required = within(rows[1]).getByRole('checkbox', { name: 'Required for field 2' });
    expect(required).not.toBeChecked();
    fireEvent.click(required);
    expect(required).toBeChecked();
  });

  it('runs the open template’s actions from the detail', () => {
    renderPage();
    openFirst();
    const detail = screen.getByRole('region', { name: 'Meeting note' });
    expect(within(detail).getByRole('link', { name: 'Use template' })).toHaveAttribute('href', '/objects/new?template=t1');
    expect(within(detail).getByRole('button', { name: 'Duplicate' })).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog', { name: 'Delete this template?' })).toBeInTheDocument();
  });

  it('asks before discarding edits', () => {
    renderPage();
    openFirst();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Standup note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    const confirm = screen.getByRole('dialog', { name: 'Discard your changes?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Standup note');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  });

  it('asks before switching templates with unsaved edits', () => {
    renderPage();
    openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Add field' }));
    fireEvent.click(screen.getByRole('button', { name: /^Report/ }));
    expect(screen.getByRole('dialog', { name: 'Discard your changes?' })).toBeInTheDocument();
  });

  it('closes at once when nothing changed', () => {
    renderPage();
    openFirst();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Name')).not.toBeInTheDocument();
  });

  it('names each field row control after its field', () => {
    renderPage();
    openFirst();
    const rows = screen.getByRole('list', { name: 'Fields' });
    const second = within(rows).getAllByRole('listitem')[1];
    expect(within(second).getByLabelText('Key for field 2')).toHaveValue('state');
    expect(within(second).getByLabelText('Label for field 2')).toHaveValue('State');
    expect(within(second).getByLabelText('Type for field 2')).toHaveValue('select');
    expect(within(second).getByLabelText('Options for field 2')).toHaveValue('Draft, Done');
    fireEvent.click(within(second).getByRole('button', { name: 'Remove field 2' }));
    expect(within(rows).getAllByRole('listitem')).toHaveLength(1);
  });

  it('asks before Duplicate replaces unsaved edits', () => {
    renderPage();
    openFirst();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Standup note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate' }));
    expect(screen.getByRole('dialog', { name: 'Discard your changes?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByLabelText('Name')).toHaveValue('Standup note');
  });

  it('shows what each field column is', () => {
    renderPage();
    openFirst();
    const head = screen.getByTestId('templates-fields-columns');
    expect(head).toHaveAttribute('aria-hidden', 'true');
    expect(head).toHaveTextContent('Label');
    expect(head).toHaveTextContent('Key');
    expect(head).toHaveTextContent('Type');
    expect(head).toHaveTextContent('Required');
  });

  describe('choosing a template', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      delete Element.prototype.scrollIntoView;
    });

    // Not the Name field: focusing an input would raise the on-screen keyboard over the form.
    it('on mobile, scrolls to the detail and focuses it, not its Name field', async () => {
      stubMatchMedia(() => true);
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      renderPage();
      openFirst();
      const detail = screen.getByRole('region', { name: 'Meeting note' });
      await waitFor(() => expect(detail).toHaveFocus());
      expect(scrollIntoView).toHaveBeenCalled();
      expect(scrollIntoView.mock.contexts[0]).toBe(detail);
    });

    it('the detail is focusable by script only (tabIndex -1 from the markup, before any focus request)', async () => {
      renderPage();
      openFirst();
      expect(screen.getByRole('region', { name: 'Meeting note' })).toHaveAttribute('tabindex', '-1');
    });

    it('on mobile, New template moves to the editor too', async () => {
      stubMatchMedia(() => true);
      const scrollIntoView = vi.fn();
      Element.prototype.scrollIntoView = scrollIntoView;
      renderPage();
      await screen.findByRole('button', { name: /^Meeting note/ });
      fireEvent.click(screen.getByRole('button', { name: 'New template' }));
      const detail = screen.getByRole('region', { name: 'New template' });
      await waitFor(() => expect(detail).toHaveFocus());
      expect(scrollIntoView.mock.contexts[0]).toBe(detail);
    });

    it('on mobile, the detail still gets focus after Discard', async () => {
      stubMatchMedia(() => true);
      Element.prototype.scrollIntoView = vi.fn();
      renderPage();
      openFirst();
      fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Standup note' } });
      screen.getByRole('button', { name: /^Report/ }).focus();
      fireEvent.click(screen.getByRole('button', { name: /^Report/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
      await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue('Report'));
      await new Promise((r) => setTimeout(r, 0));
      expect(screen.getByRole('region', { name: 'Report' })).toHaveFocus();
    });

    it('on desktop, leaves focus on the row', async () => {
      renderPage();
      const row = screen.getByRole('button', { name: /^Meeting note/ });
      row.focus();
      fireEvent.click(row);
      await new Promise((r) => setTimeout(r, 0));
      expect(row).toHaveFocus();
    });
  });
});
