import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', timezone: 'Africa/Accra' } }) }));

import MetaChips from './MetaChips';

describe('MetaChips', () => {
  const tags = Array.from({ length: 15 }, (_, i) => ({ id: `t${i + 1}`, name: `tag${i + 1}` }));
  const base = { status: 'active', due_at: null, remind_at: null };

  it('shows status, domains, #tags and the due day, then "+ Add"', () => {
    const object = { ...base, due_at: '2026-10-16T17:00:00Z' };
    render(<MetaChips object={object} domains={[{ id: 'd1', name: 'Engineering' }]} tags={tags.slice(0, 2)} onAdd={vi.fn()} />);
    const texts = [...document.querySelectorAll('.ui-chip')].map((c) => c.textContent);
    expect(texts).toEqual(['Active', 'Engineering', '#tag1', '#tag2', 'Due Fri 16 Oct', '+ Add']);
  });

  it('past 8 domain and tag chips, the rest collapse to "+N more", which opens Properties', () => {
    const onAdd = vi.fn();
    render(<MetaChips object={base} domains={[]} tags={tags} onAdd={onAdd} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
    for (let i = 1; i <= 8; i += 1) expect(screen.getByText(`#tag${i}`)).toBeInTheDocument();
    expect(screen.queryByText('#tag9')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+7 more' }));
    expect(onAdd).toHaveBeenCalledWith('properties');
  });

  it('"+ Add" asks for the Properties tab', () => {
    const onAdd = vi.fn();
    render(<MetaChips object={base} domains={[]} tags={[]} onAdd={onAdd} />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add' }));
    expect(onAdd).toHaveBeenCalledWith('properties');
  });

  it('the due day is in the profile timezone: 2026-10-16T17:00Z in Africa/Accra is "Due Fri 16 Oct"', () => {
    render(<MetaChips object={{ ...base, due_at: '2026-10-16T17:00Z' }} domains={[]} tags={[]} onAdd={vi.fn()} />);
    expect(screen.getByText('Due Fri 16 Oct')).toBeInTheDocument();
  });

  it('a reminder shows its day and time in the profile timezone, to viewers too', () => {
    render(<MetaChips object={{ ...base, remind_at: '2026-10-16T17:30:00Z' }} domains={[]} tags={[]} onAdd={vi.fn()} readOnly />);
    expect(screen.getByText('Remind Fri 16 Oct 17:30')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '+ Add' })).not.toBeInTheDocument();
  });
});
