import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { stubMatchMedia } from '../../test/matchMedia';
import SharePanel from './SharePanel';
import type { useShares } from './hooks/useShares';

type Shares = ReturnType<typeof useShares>;

const ROWS = [
  { id: 'invite:i1', shared_with_email: 'tunde@mail.com', role: 'viewer', created_at: '2026-12-01T00:00:00Z', pending: true },
  { id: 's1', shared_with_email: 'kofi@studio.com', role: 'editor', created_at: '2026-11-30T00:00:00Z' },
];

function makeShares(over: Partial<Shares> = {}): Shares {
  return {
    shares: ROWS, email: '', setEmail: vi.fn(), role: 'viewer', setRole: vi.fn(), sharing: false,
    load: vi.fn(), add: vi.fn((e: { preventDefault: () => void }) => e.preventDefault()), revoke: vi.fn(),
    ...over,
  } as unknown as Shares;
}

function renderShare(shares = makeShares()) {
  const onClose = vi.fn();
  render(<SharePanel open shares={shares} onClose={onClose} title="Ranking design" ownerEmail="me@example.com" />);
  return { shares, onClose, dialog: screen.getByRole('dialog', { name: 'Share "Ranking design"' }) };
}

afterEach(() => { vi.restoreAllMocks(); });

describe('Share dialog (board 15)', () => {
  it('invites by email with a Can view / Can edit role', () => {
    stubMatchMedia(() => false);
    const { shares, dialog } = renderShare(makeShares({ email: 'a@b.co' }));
    expect(dialog).toHaveClass('ui-dialog-panel--md');
    expect(within(dialog).getByLabelText('Email')).toHaveAttribute('type', 'email');
    const role = within(dialog).getByLabelText('Role');
    expect(within(role).getAllByRole('option').map((o) => o.textContent)).toEqual(['Can view', 'Can edit']);
    fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'c@d.co' } });
    expect(shares.setEmail).toHaveBeenCalledWith('c@d.co');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send invite' }));
    expect(shares.add).toHaveBeenCalledTimes(1);
  });

  it('lists the owner, people with access (Remove) and pending invites (Cancel)', () => {
    stubMatchMedia(() => false);
    const { shares, dialog } = renderShare();
    const people = within(dialog).getByRole('list', { name: 'People with access' });
    const [owner, kofi] = within(people).getAllByRole('listitem');
    expect(owner).toHaveTextContent('me@example.com (you)');
    expect(owner).toHaveTextContent('Owner');
    expect(within(owner).queryByRole('button')).not.toBeInTheDocument();
    expect(kofi).toHaveTextContent('Can edit');
    fireEvent.click(within(kofi).getByRole('button', { name: 'Remove kofi@studio.com' }));
    expect(shares.revoke).toHaveBeenLastCalledWith('s1');

    const pending = within(dialog).getByRole('list', { name: 'Pending invites' });
    const [invite] = within(pending).getAllByRole('listitem');
    expect(invite).toHaveTextContent('tunde@mail.com');
    expect(invite).toHaveTextContent('Can view');
    fireEvent.click(within(invite).getByRole('button', { name: /^Cancel/ }));
    expect(shares.revoke).toHaveBeenLastCalledWith('invite:i1');
  });

  it('public links are shown as coming later, with a disabled switch', () => {
    stubMatchMedia(() => false);
    const { dialog } = renderShare(makeShares({ shares: [] }));
    expect(within(dialog).queryByRole('list', { name: 'Pending invites' })).not.toBeInTheDocument();
    expect(within(dialog).getByText('Anyone with the link can read. Coming later.')).toBeInTheDocument();
    expect(within(dialog).getByRole('switch', { name: 'Public link' })).toBeDisabled();
  });
});
