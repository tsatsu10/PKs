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

import AiSection from './AiSection';

const KEYS = [
  { id: 'k1', name: 'Personal Claude', provider_type: 'anthropic' },
  { id: 'k2', name: 'Work Claude', provider_type: 'anthropic' },
];

beforeEach(() => {
  sb.current!.calls.length = 0;
  sb.current!.respond = (call) => ({ data: call.table === 'user_ai_providers' ? KEYS : [], error: null });
});

const renderSection = () => renderWithClient(<ToastProvider><AiSection /></ToastProvider>);
const keysCard = () => screen.getByRole('region', { name: 'Your API keys' });

describe('AiSection', () => {
  it('shows two saved keys for the same provider as two named rows', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Your API keys' });
    const rows = within(keysCard()).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText('Personal Claude')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Work Claude')).toBeInTheDocument();
    for (const row of rows) {
      expect(row).toHaveTextContent('Claude');
      expect(row).toHaveTextContent('Key saved');
    }
  });

  it('Remove deletes that key by id', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Your API keys' });
    fireEvent.click(within(keysCard()).getByRole('button', { name: 'Remove Work Claude' }));
    await waitFor(() => {
      const del = sb.current!.calls.find((c) => c.table === 'user_ai_providers' && c.ops.some(([m]) => m === 'delete'));
      expect(del?.ops).toContainEqual(['eq', ['id', 'k2']]);
      expect(del?.ops).toContainEqual(['eq', ['user_id', 'u1']]);
    });
  });

  it('the Add a key form has Name, Provider, the key field and Save key', async () => {
    renderSection();
    const form = await screen.findByRole('region', { name: 'Add a key' });
    expect(within(form).getByRole('textbox', { name: 'Name' })).toBeInTheDocument();
    expect(within(form).getByRole('combobox', { name: 'Provider' })).toHaveValue('anthropic');
    expect(within(form).getByPlaceholderText('Paste API key')).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Save key' })).toBeInTheDocument();
  });

  it('Save key inserts a named key for the chosen provider', async () => {
    renderSection();
    const form = await screen.findByRole('region', { name: 'Add a key' });
    fireEvent.change(within(form).getByRole('combobox', { name: 'Provider' }), { target: { value: 'deepseek' } });
    fireEvent.change(within(form).getByRole('textbox', { name: 'Name' }), { target: { value: 'Team DeepSeek' } });
    fireEvent.change(within(form).getByPlaceholderText('Paste API key'), { target: { value: 'sk-0123456789abcdef0123456789' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save key' }));
    await waitFor(() => {
      const ins = sb.current!.calls.find((c) => c.table === 'user_ai_providers' && c.ops.some(([m]) => m === 'insert'));
      expect(ins?.ops[0]).toEqual(['insert', [{ user_id: 'u1', name: 'Team DeepSeek', provider_type: 'deepseek', api_key: 'sk-0123456789abcdef0123456789' }]]);
    });
  });

  it('says who processes the text', async () => {
    renderSection();
    await screen.findByRole('region', { name: 'Your API keys' });
    expect(screen.getByText(/the object text you choose is sent to Anthropic or DeepSeek/)).toBeInTheDocument();
  });
});
