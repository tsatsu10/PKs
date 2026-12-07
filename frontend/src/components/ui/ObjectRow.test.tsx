import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ObjectRow from './ObjectRow';

const base = { id: '1', title: 'Hello', type: 'research_paper', updated_at: new Date().toISOString() };
const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('ObjectRow', () => {
  it('puts a long title in the title attribute', () => {
    const title = 'x'.repeat(200);
    wrap(<ObjectRow object={{ ...base, title }} href="/o/1" />);
    expect(screen.getByText(title)).toHaveAttribute('title', title);
  });

  it('defaults meta to type label and relative time, and links to href', () => {
    wrap(<ObjectRow object={base} href="/o/1" />);
    expect(screen.getByText(/research paper · Just now/)).toBeTruthy();
    expect(screen.getByRole('link')).toHaveAttribute('href', '/o/1');
  });

  it('uses a passed meta and the sm size', () => {
    const { container } = wrap(<ObjectRow object={base} meta="Work · #a" size="sm" selected href="/o/1" />);
    expect(screen.getByText('Work · #a')).toBeTruthy();
    expect(container.querySelector('.ui-object-row')).toHaveClass('ui-object-row--sm');
    expect(screen.getByRole('link')).toHaveAttribute('aria-current', 'true');
  });

  it('names the pin icon as an image', () => {
    wrap(<ObjectRow object={{ ...base, is_pinned: true }} href="/o/1" />);
    expect(screen.getByRole('img', { name: 'Pinned' })).toBeTruthy();
  });

  it('without href is plain content, and titleContent replaces the title text', () => {
    wrap(<ObjectRow object={base} size="sm" titleContent={<mark>Hel</mark>} />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Hel').tagName).toBe('MARK');
    expect(screen.getByTitle('Hello')).toContainElement(screen.getByText('Hel'));
  });
});
