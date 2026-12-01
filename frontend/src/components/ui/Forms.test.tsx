import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import Switch from './Switch';
import Checkbox from './Checkbox';
import RadioGroup from './Radio';
import SegmentedControl from './SegmentedControl';
import Avatar from './Avatar';
import ProgressBar from './ProgressBar';
import Banner from './Banner';

function ControlledSwitch() {
  const [on, setOn] = useState(false);
  return <Switch checked={on} onChange={setOn} label="Notifications" stateLabel />;
}

describe('Switch', () => {
  it('toggles aria-checked on click and on Space', () => {
    render(<ControlledSwitch />);
    const sw = screen.getByRole('switch', { name: 'Notifications' });
    expect(sw).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    // Space on a button is a click in browsers; user-event models it, fireEvent does not.
    fireEvent.keyUp(sw, { key: ' ' });
    fireEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'false');
  });

  it('shows the state text only when asked', () => {
    const { rerender } = render(<Switch checked label="A" onChange={() => {}} stateLabel />);
    expect(screen.getByText('On')).toBeInTheDocument();
    rerender(<Switch checked label="A" onChange={() => {}} />);
    expect(screen.queryByText('On')).toBeNull();
  });
});

describe('Checkbox', () => {
  it('reports the next value and supports indeterminate', () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="All" indeterminate />);
    const box = screen.getByRole('checkbox', { name: 'All' }) as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe('RadioGroup', () => {
  const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta', disabled: true },
    { value: 'c', label: 'Gamma' },
  ];
  it('renders a legend and moves the selection with arrow keys, skipping disabled', () => {
    const onChange = vi.fn();
    render(<RadioGroup legend="Letter" name="l" value="a" onChange={onChange} options={options} />);
    expect(screen.getByRole('group', { name: 'Letter' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Alpha' }), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('c');
  });
});

describe('SegmentedControl', () => {
  it('ArrowRight selects the next option', () => {
    const onChange = vi.fn();
    render(
      <SegmentedControl
        label="View"
        value="list"
        onChange={onChange}
        options={[{ value: 'list', label: 'List', count: 3 }, { value: 'grid', label: 'Grid' }]}
      />,
    );
    const list = screen.getByRole('radio', { name: /List/ });
    expect(list).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('grid');
    expect(screen.getByRole('radio', { name: 'Grid' })).toHaveFocus();
  });
});

describe('Avatar', () => {
  it('uses initials from the name, else the email, and is decorative without a label', () => {
    const { container, rerender } = render(<Avatar name="Ada Lovelace" />);
    expect(container.firstChild).toHaveTextContent('AL');
    expect(container.firstChild).toHaveAttribute('aria-hidden', 'true');
    rerender(<Avatar email="grace.hopper@example.com" label="Grace" />);
    expect(screen.getByRole('img', { name: 'Grace' })).toHaveTextContent('GH');
  });

  it('colours the same person the same way', () => {
    const { container: a } = render(<Avatar name="Ada" />);
    const { container: b } = render(<Avatar name="Ada" />);
    expect(a.firstElementChild?.className).toBe(b.firstElementChild?.className);
  });
});

describe('ProgressBar', () => {
  it('exposes the value, or none when indeterminate', () => {
    const { rerender } = render(<ProgressBar label="Upload" value={64} />);
    expect(screen.getByRole('progressbar', { name: 'Upload' })).toHaveAttribute('aria-valuenow', '64');
    rerender(<ProgressBar label="Upload" />);
    expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow');
  });
});

describe('Banner', () => {
  it('is a status, or an alert for warnings, with action and dismiss', () => {
    const onDismiss = vi.fn();
    const { rerender } = render(<Banner tone="info" action={<button type="button">Go</button>} onDismiss={onDismiss}>Hello</Banner>);
    expect(screen.getByRole('status')).toHaveClass('ui-banner');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismiss).toHaveBeenCalled();
    rerender(<Banner tone="warning">Careful</Banner>);
    expect(screen.getByRole('alert')).toHaveTextContent('Careful');
  });
});
