import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within, waitFor } from '@testing-library/react';
import { renderWithClient } from '../../../test/queryTestUtils';
import { ToastProvider } from '../../../components/ui/Toaster';

const sb = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../../test/supabaseMock').mockSupabase> }));
vi.mock('../../../lib/supabase', async () => {
  const { mockSupabase } = await import('../../../test/supabaseMock');
  sb.current = mockSupabase();
  return { supabase: sb.current.client };
});
vi.mock('../../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const entities = vi.hoisted(() => ({
  createDomain: vi.fn(async (name: string) => ({ id: `d-${name}`, name })),
  createTag: vi.fn(async (name: string) => ({ id: `t-${name}`, name })),
}));
vi.mock('../../../lib/entities', () => entities);

import DomainsTagsSection from './DomainsTagsSection';

const DOMAINS = [{ id: 'd1', name: 'Engineering' }, { id: 'd2', name: 'Work' }];
const TAGS = ['design', 'postgres', 'search', 'security', 'ux'].map((name, i) => ({ id: `t${i}`, name }));

beforeEach(() => {
  entities.createDomain.mockClear();
  entities.createTag.mockClear();
  sb.current!.calls.length = 0;
  sb.current!.respond = (call) => ({ data: call.table === 'domains' ? DOMAINS : call.table === 'tags' ? TAGS : [], error: null });
});

const renderSection = () => renderWithClient(<ToastProvider><DomainsTagsSection /></ToastProvider>);
const domainsCard = () => screen.getByRole('region', { name: 'Domains' });
const tagsCard = () => screen.getByRole('region', { name: 'Tags' });

describe('DomainsTagsSection', () => {
  it('lists the domains as rows', async () => {
    renderSection();
    expect(await within(domainsCard()).findByText('Work')).toBeInTheDocument();
    expect(within(domainsCard()).getByText('Engineering')).toBeInTheDocument();
  });

  it('"+ New" opens an inline field; a case-insensitive duplicate shows an alert and makes no create call', async () => {
    renderSection();
    await within(domainsCard()).findByText('Work');
    fireEvent.click(within(domainsCard()).getByRole('button', { name: 'New domain' }));
    const input = within(domainsCard()).getByRole('textbox', { name: 'New domain' });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: 'work' } });
    fireEvent.submit(input);
    expect(await within(domainsCard()).findByRole('alert')).toHaveTextContent('“work” is already used by the domain “Work”.');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(entities.createDomain).not.toHaveBeenCalled();
  });

  it('Escape closes the field and puts focus back on "+ New"', async () => {
    renderSection();
    await within(domainsCard()).findByText('Work');
    const open = within(domainsCard()).getByRole('button', { name: 'New domain' });
    fireEvent.click(open);
    expect(open).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(within(domainsCard()).getByRole('textbox', { name: 'New domain' }), { key: 'Escape' });
    expect(within(domainsCard()).queryByRole('textbox', { name: 'New domain' })).toBeNull();
    expect(open).toHaveFocus();
  });

  it('a new name creates the domain', async () => {
    renderSection();
    await within(domainsCard()).findByText('Work');
    fireEvent.click(within(domainsCard()).getByRole('button', { name: 'New domain' }));
    const input = within(domainsCard()).getByRole('textbox', { name: 'New domain' });
    fireEvent.change(input, { target: { value: 'Health' } });
    fireEvent.submit(input);
    await waitFor(() => expect(entities.createDomain).toHaveBeenCalledWith('Health'));
    expect(await within(domainsCard()).findByText('Health')).toBeInTheDocument();
  });

  it('Delete asks first, then deletes that domain', async () => {
    renderSection();
    await within(domainsCard()).findByText('Work');
    fireEvent.click(within(domainsCard()).getByRole('button', { name: 'Delete domain Work' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete “Work”?' });
    expect(sb.current!.calls.some((c) => c.table === 'domains' && c.ops.some(([m]) => m === 'delete'))).toBe(false);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete domain' }));
    await waitFor(() => {
      const del = sb.current!.calls.find((c) => c.table === 'domains' && c.ops.some(([m]) => m === 'delete'));
      expect(del?.ops).toContainEqual(['eq', ['id', 'd2']]);
    });
  });

  it('a failed unlink shows the error and keeps the domain', async () => {
    sb.current!.respond = (call) => {
      if (call.table === 'knowledge_object_domains') return { data: null, error: { code: '42501', message: 'denied' } };
      return { data: call.table === 'domains' ? DOMAINS : call.table === 'tags' ? TAGS : [], error: null };
    };
    renderSection();
    await within(domainsCard()).findByText('Work');
    fireEvent.click(within(domainsCard()).getByRole('button', { name: 'Delete domain Work' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete “Work”?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete domain' }));
    expect(await screen.findByText(/^Permission denied\./)).toHaveAttribute('role', 'alert');
    expect(sb.current!.calls.some((c) => c.table === 'domains' && c.ops.some(([m]) => m === 'delete'))).toBe(false);
  });

  it('filtering tags narrows the chips', async () => {
    renderSection();
    await within(tagsCard()).findByText('#search');
    expect(within(tagsCard()).getAllByRole('button', { name: /^Delete tag / })).toHaveLength(5);
    fireEvent.change(within(tagsCard()).getByRole('searchbox', { name: 'Filter tags' }), { target: { value: 'se' } });
    expect(within(tagsCard()).getByText('#search')).toBeInTheDocument();
    expect(within(tagsCard()).getByText('#security')).toBeInTheDocument();
    expect(within(tagsCard()).queryByText('#postgres')).toBeNull();
    expect(within(tagsCard()).queryByText('#design')).toBeNull();
    expect(within(tagsCard()).getAllByRole('button', { name: /^Delete tag / })).toHaveLength(2);
  });

  it('a tag chip\'s Delete asks first', async () => {
    renderSection();
    await within(tagsCard()).findByText('#ux');
    fireEvent.click(within(tagsCard()).getByRole('button', { name: 'Delete tag ux' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete tag “ux”?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete tag' }));
    await waitFor(() => {
      const del = sb.current!.calls.find((c) => c.table === 'tags' && c.ops.some(([m]) => m === 'delete'));
      expect(del?.ops).toContainEqual(['eq', ['id', 't4']]);
    });
  });
});
