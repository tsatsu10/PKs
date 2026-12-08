import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Switch from './Switch';

function ControlledSwitch() {
  const [on, setOn] = useState(false);
  return <Switch checked={on} onChange={setOn} label="Notifications" stateLabel />;
}

describe('Switch', () => {
  it('toggles aria-checked on click', () => {
    render(<ControlledSwitch />);
    const sw = screen.getByRole('switch', { name: 'Notifications' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('toggles on Space and Enter from the keyboard', async () => {
    const user = userEvent.setup();
    render(<ControlledSwitch />);
    const sw = screen.getByRole('switch', { name: 'Notifications' });
    await user.tab();
    expect(sw).toHaveFocus();
    await user.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'true');
    await user.keyboard('{Enter}');
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('shows the state text only when asked', () => {
    const { rerender } = render(<Switch checked label="A" onChange={() => {}} stateLabel />);
    expect(screen.getByText('On')).toBeInTheDocument();
    rerender(<Switch checked label="A" onChange={() => {}} />);
    expect(screen.queryByText('On')).toBeNull();
  });

  it('labelHidden keeps the name for assistive tech only', () => {
    render(<Switch checked label="Send events to Zapier" labelHidden onChange={() => {}} stateLabel />);
    expect(screen.getByRole('switch', { name: 'Send events to Zapier' })).toBeInTheDocument();
    expect(screen.getByText('Send events to Zapier')).toHaveClass('ui-visually-hidden');
  });
});
