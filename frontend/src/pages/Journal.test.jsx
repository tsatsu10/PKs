import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axeViolations, axeWcagViolations } from '../test/axe';

vi.mock('../lib/supabase', () => ({ supabase: {} }));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('../components/ui/Toaster', () => ({ useToast: () => ({ addToast: () => {} }) }));
vi.mock('../lib/useNotifyError', () => ({ useNotifyError: () => (_e, m) => m }));
vi.mock('../features/shell/CrumbContext', () => ({ useSetCrumb: () => {} }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({}) }));
vi.mock('../data/journal', () => ({
  useJournalMonth: (_u, start) => ({ isPending: false, data: [start] }),
  useJournalDay: () => ({ isPending: false, isSuccess: true, data: null }),
  invalidateJournal: () => {},
}));

import Journal from './Journal';

const RULES = [
  'aria-required-children', 'aria-required-parent', 'aria-allowed-role', 'aria-allowed-attr',
  'aria-prohibited-attr', 'aria-valid-attr-value', 'nested-interactive', 'button-name', 'list', 'listitem',
];

describe('Journal calendar (/today)', () => {
  it('has no structural ARIA violations', async () => {
    const { container } = render(<Journal />);
    expect(await axeViolations(container, RULES)).toEqual([]);
    expect(await axeWcagViolations(container)).toEqual([]);
  });

  it('names each day with its weekday and entry state', () => {
    render(<Journal />);
    const first = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const weekday = first.toLocaleString('default', { weekday: 'long' });
    expect(screen.getByRole('button', { name: new RegExp(`^${weekday} 1 .*, has entry$`) })).toBeInTheDocument();
  });
});
