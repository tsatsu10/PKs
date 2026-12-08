import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import type { ReactElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import MobileHeader from './MobileHeader';

afterEach(cleanup);

const mount = (ui: ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('MobileHeader', () => {
  it('has a back pill that names the parent and links to it', () => {
    mount(<MobileHeader back={{ label: 'Home', to: '/' }} />);
    const back = screen.getByRole('link', { name: 'Back to Home' });
    expect(back).toHaveAttribute('href', '/');
    expect(back).toHaveTextContent('Home');
  });

  it('renders the title as the h1, and the trailing slot', () => {
    mount(<MobileHeader back={{ label: 'You', to: '/you' }} title="Trash" trailing={<button type="button">Select</button>} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Trash' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument();
  });

  it('without a title has no heading (the page keeps its own h1)', () => {
    mount(<MobileHeader back={{ label: 'All objects', to: '/objects' }} />);
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
