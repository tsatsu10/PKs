import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Page from './Page';

// jsdom applies no CSS: check the rules.
const css = readFileSync(join(__dirname, 'Page.css'), 'utf8');

describe('Page', () => {
  it('renders one h1 with the title', () => {
    render(<Page title="Templates"><p>Body</p></Page>);
    const headings = screen.getAllByRole('heading', { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent('Templates');
    expect(headings[0]).toHaveAttribute('tabindex', '-1');
    expect(screen.getByText('Body')).toBeInTheDocument();
  });

  it('keeps a hidden title in the accessibility tree', () => {
    render(<Page title="Dashboard" titleHidden />);
    const h1 = screen.getByRole('heading', { level: 1, name: 'Dashboard' });
    expect(h1).toHaveClass('ui-visually-hidden');
  });

  it('renders actions beside the title', () => {
    render(<Page title="Templates" actions={<button type="button">New template</button>} />);
    const header = screen.getByRole('heading', { level: 1 }).parentElement!;
    expect(header).toContainElement(screen.getByRole('button', { name: 'New template' }));
  });

  it('applies the width asked for', () => {
    const { container } = render(<Page title="Search" width="narrow" />);
    expect(container.firstElementChild).toHaveClass('ui-page', 'ui-page--narrow');
  });

  it('the page padding is desktop only (769 px up): at 768 px the layout gutter is the only one', () => {
    expect(css).toMatch(/@media \(min-width: 769px\) \{\s*\.ui-page \{ padding/);
    expect(css).not.toContain('min-width: 768px');
  });

  it('on a phone the title is the large 30/800 title (mobile-inventory §1.2)', () => {
    const mobile = css.slice(css.indexOf('@media (max-width: 768px)'));
    expect(mobile).toMatch(/\.ui-page-title\s*\{[^}]*font-size:\s*var\(--pks-text-size-display-lg\)[^}]*font-weight:\s*var\(--pks-text-weight-extrabold\)/);
  });
});
