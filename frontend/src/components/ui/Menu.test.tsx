import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import Menu from './Menu';

function setup() {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <Menu
      trigger={(p) => <button type="button" {...p}>Actions</button>}
      items={[
        { id: 'edit', label: 'Edit', onSelect: onEdit },
        { id: 'del', label: 'Delete', danger: true, onSelect: onDelete },
        { id: 'dup', label: 'Duplicate', onSelect: () => {} },
      ]}
    />,
  );
  return { onEdit, onDelete, trigger: screen.getByRole('button', { name: 'Actions' }) };
}

describe('Menu', () => {
  it('opens on Enter and focuses the first item', () => {
    const { trigger } = setup();
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('moves with arrows and type-ahead, and Escape closes and refocuses the trigger', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Edit' }), { key: 'ArrowDown' });
    expect(screen.getByRole('menuitem', { name: 'Duplicate' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'e' });
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it('selecting calls onSelect and closes', () => {
    const { trigger, onEdit } = setup();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('puts the danger item last, after a separator', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    const items = screen.getAllByRole('menuitem');
    expect(items[items.length - 1]).toHaveTextContent('Delete');
    expect(items[items.length - 1]).toHaveClass('ui-menu-item--danger');
    expect(items[items.length - 1].previousElementSibling).toHaveAttribute('role', 'separator');
  });

  it('Tab closes the menu and returns focus to the trigger', () => {
    const { trigger } = setup();
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Edit' }), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("a single-key shortcut picks its item while the menu is open; the key is in aria-keyshortcuts, not the name", () => {
    const onHistory = vi.fn();
    render(
      <Menu
        trigger={(p) => <button type="button" {...p}>More</button>}
        items={[
          { id: 'dup', label: 'Duplicate', onSelect: () => {} },
          { id: 'history', label: 'Version history', shortcut: ['H'], onSelect: onHistory },
        ]}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'More' });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Version history' })).toHaveAttribute('aria-keyshortcuts', 'H');
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'h' });
    expect(onHistory).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger).toHaveFocus();
  });
});
