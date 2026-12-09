import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Checkbox from './Checkbox';

describe('Checkbox', () => {
  it('reports the next value and supports indeterminate', () => {
    const onChange = vi.fn();
    render(<Checkbox checked={false} onChange={onChange} label="All" indeterminate />);
    const box = screen.getByRole('checkbox', { name: 'All' }) as HTMLInputElement;
    expect(box.indeterminate).toBe(true);
    fireEvent.click(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('a hidden-label checkbox is a 44 px hit area on mobile and touch', () => {
    render(<Checkbox checked={false} onChange={() => {}} label="Select row" labelHidden />);
    const label = screen.getByRole('checkbox', { name: 'Select row' }).closest('label');
    expect(label).toHaveClass('ui-check', 'ui-check--bare');
    // jsdom applies no CSS: check the rule.
    const css = readFileSync(join(__dirname, 'Checkbox.css'), 'utf8');
    const block = css.match(/@media \(max-width: 768px\), \(pointer: coarse\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
    const rule = block.match(/\.ui-check--bare\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(rule).toMatch(/min-width:\s*var\(--pks-size-touch-target\)/);
    expect(rule).toMatch(/min-height:\s*var\(--pks-size-touch-target\)/);
    // The hit area grows around the 18 px box, not the box's place: it stays where a table
    // cell or a row puts it instead of moving 13 px into a 44 px slot: (18 - 44) / 2, from the token.
    expect(rule).toMatch(/margin:\s*calc\(\(18px - var\(--pks-size-touch-target\)\) \/ 2\)/);
  });

  it('a visible-label checkbox has no bare modifier', () => {
    render(<Checkbox checked={false} onChange={() => {}} label="All" />);
    expect(screen.getByRole('checkbox', { name: 'All' }).closest('label')).not.toHaveClass('ui-check--bare');
  });
});
