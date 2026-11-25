import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Breadcrumbs from './Breadcrumbs';

const items = [{ label: 'Library', to: '/library' }, { label: 'Engineering', to: '/d/eng' }, { label: 'Snippets' }];

describe('Breadcrumbs', () => {
  it('puts the separator between items, not after the last', () => {
    const { container } = render(<MemoryRouter><Breadcrumbs items={items} separator="›" /></MemoryRouter>);
    const lis = container.querySelectorAll('li');
    expect(lis).toHaveLength(3);
    expect(container.querySelectorAll('.breadcrumbs-sep')).toHaveLength(2);
    expect(lis[0]).toHaveTextContent(/^Library›$/);
    expect(lis[1]).toHaveTextContent(/^Engineering›$/);
    expect(lis[2]).toHaveTextContent(/^Snippets$/);
  });

  it('defaults to "/" and marks the current page', () => {
    const { container } = render(<MemoryRouter><Breadcrumbs items={items} /></MemoryRouter>);
    expect([...container.querySelectorAll('.breadcrumbs-sep')].map((s) => s.textContent)).toEqual(['/', '/']);
    expect(screen.getByText('Snippets')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Library' })).toHaveAttribute('href', '/library');
  });
});
