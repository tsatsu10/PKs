import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import ConfigError from './ConfigError';

describe('ConfigError', () => {
  it('says PKS could not start and names each missing variable in the board 38 sentence', () => {
    render(<ConfigError missing={['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']} />);
    expect(screen.getByRole('heading', { name: "PKS couldn't start" })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'The app is missing its server settings. If you run PKS yourself, set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild.',
    );
  });

  it('names only what is missing', () => {
    render(<ConfigError missing={['VITE_SUPABASE_ANON_KEY']} />);
    expect(screen.getByRole('alert')).toHaveTextContent('set VITE_SUPABASE_ANON_KEY, then rebuild.');
    expect(screen.getByRole('alert')).not.toHaveTextContent('VITE_SUPABASE_URL');
  });
});
