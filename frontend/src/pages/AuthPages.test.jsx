import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: () => Promise.resolve({ data: { session: { user: { id: 'u1' } } } }) } },
  isPasswordRecovery: () => true,
  clearPasswordRecovery: () => {},
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: null, login: () => {}, clearSessionExpired: () => {} }) }));
vi.mock('../components/Turnstile', () => ({ default: () => null }));

import Login from './Login';
import Register from './Register';
import ForgotPassword from './ForgotPassword';
import ResetPassword from './ResetPassword';

const renderAt = (ui) => render(<MemoryRouter>{ui}</MemoryRouter>);

/** Auth fields are the 48 px Input and the submit the 48 px Button (board 01, 09, 10; ruling: auth inputs are 48 px). */
function expectLargeControls(fields, submit) {
  for (const name of fields) expect(screen.getByLabelText(name)).toHaveClass('ui-input', 'ui-input--lg');
  expect(screen.getByRole('button', { name: submit })).toHaveClass('ui-button', 'ui-button--primary', 'ui-button--lg');
}

describe('auth pages use the large primitives', () => {
  it('Sign in', () => {
    renderAt(<Login />);
    expectLargeControls(['Email', 'Password'], 'Sign in');
  });

  it('Create account', () => {
    renderAt(<Register />);
    expectLargeControls(['Name', 'Email', 'Password'], 'Create account');
  });

  it('Reset your password', () => {
    renderAt(<ForgotPassword />);
    expectLargeControls(['Email'], 'Send reset link');
  });

  it('Choose a new password', async () => {
    renderAt(<ResetPassword />);
    await screen.findByLabelText('New password');
    expectLargeControls(['New password', 'Confirm password'], 'Save and sign in');
  });
});

describe('auth brand panel', () => {
  it('the chips shrink to fit the column instead of being clipped (about 900 to 1330 px)', () => {
    // jsdom applies no CSS: check the rule.
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'Auth.css'), 'utf8');
    const rule = css.match(/\.auth-brand-chip\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/flex:\s*1 1 10rem/);
    expect(rule).toMatch(/min-width:\s*0/);
  });
});
