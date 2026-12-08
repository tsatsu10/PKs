import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { stubMatchMedia } from '../../../test/matchMedia';
import { ThemeProvider } from '../../../context/ThemeContext';
import AppearanceSection from './AppearanceSection';

beforeEach(() => {
  localStorage.setItem('pks-theme', 'dark');
  stubMatchMedia(() => false);
});
afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

const renderSection = () => render(<ThemeProvider><AppearanceSection /></ThemeProvider>);

describe('AppearanceSection', () => {
  it('offers Dark, Light and System as one radio group with the current theme checked', () => {
    renderSection();
    const group = screen.getByRole('group', { name: 'Theme' });
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['dark', 'light', 'system']);
    expect(within(group).getByRole('radio', { name: 'Dark' })).toBeChecked();
  });

  it('choosing Light applies it to <html data-theme>', () => {
    renderSection();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(screen.getByRole('radio', { name: 'Light' })).toBeChecked();
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('pks-theme')).toBe('light');
  });

  it('System follows the device', () => {
    renderSection();
    fireEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(localStorage.getItem('pks-theme')).toBe('system');
    // The stub says the device doesn't prefer light.
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});
