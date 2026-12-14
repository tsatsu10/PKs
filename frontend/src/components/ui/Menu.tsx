import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import Kbd from './Kbd';
import usePanelAlign from './usePanelAlign';
import './Popover.css';
import './Menu.css';

export interface MenuItem {
  id: string;
  label: string;
  icon?: LucideIcon;
  /** Key names, as for Kbd. A single key (e.g. ['H']) also picks the item while the menu is open. */
  shortcut?: string[];
  danger?: boolean;
  onSelect: () => void;
}

export interface MenuTriggerProps {
  ref: Ref<HTMLButtonElement>;
  'aria-haspopup': 'menu';
  'aria-expanded': boolean;
  'aria-controls': string | undefined;
  onClick: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}

export interface MenuProps {
  trigger: (props: MenuTriggerProps) => ReactNode;
  items: (MenuItem | 'separator')[];
  align?: 'start' | 'end';
}

/** Danger items go last, after a separator, wherever the caller listed them. */
function arrange(items: (MenuItem | 'separator')[]): (MenuItem | 'separator')[] {
  const safe = items.filter((i) => i === 'separator' || !i.danger);
  const danger = items.filter((i) => i !== 'separator' && i.danger);
  if (danger.length === 0) return items;
  return [...safe, ...(safe.length && safe[safe.length - 1] !== 'separator' ? ['separator' as const] : []), ...danger];
}

/**
 * WAI-ARIA menu button. Opening focuses an item; arrows, Home/End and first-letter type-ahead move
 * between items; an item's single-key shortcut picks it; Escape closes with focus back on the
 * trigger; Tab or a click outside just closes.
 */
export default function Menu({ trigger, items, align = 'start' }: MenuProps) {
  const [open, setOpen] = useState(false);
  const [focusAt, setFocusAt] = useState<'first' | 'last'>('first');
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => arrange(items), [items]);
  usePanelAlign(open, align, triggerRef, menuRef);

  const itemEls = useCallback(
    () => Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
    [],
  );

  useEffect(() => {
    if (!open) return;
    const els = itemEls();
    (focusAt === 'last' ? els[els.length - 1] : els[0])?.focus();
  }, [open, focusAt, itemEls]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (menuRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      // Deliberately no refocus: the click already moved focus to where the user pointed.
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) triggerRef.current?.focus();
  };

  const openAt = (at: 'first' | 'last') => { setFocusAt(at); setOpen(true); };
  const select = (item: MenuItem) => { close(true); item.onSelect(); };

  const onTriggerKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openAt('first');
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      openAt('last');
    }
  };

  const onMenuKeyDown = (e: KeyboardEvent) => {
    const els = itemEls();
    const at = els.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => { e.preventDefault(); els[(i + els.length) % els.length]?.focus(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(els.length - 1);
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab') close(true); // focus returns to the trigger, then Tab moves on from there
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const ch = e.key.toLowerCase();
      const picked = rows.find((r): r is MenuItem => r !== 'separator' && r.shortcut?.length === 1 && r.shortcut[0].toLowerCase() === ch);
      if (picked) { e.preventDefault(); select(picked); return; }
      const ordered = [...els.slice(at + 1), ...els.slice(0, at + 1)];
      const hit = ordered.find((el) => el.dataset.label?.toLowerCase().startsWith(ch));
      if (hit) { e.preventDefault(); hit.focus(); }
    }
  };

  return (
    <div className="ui-popover">
      {trigger({
        ref: triggerRef,
        'aria-haspopup': 'menu',
        'aria-expanded': open,
        'aria-controls': open ? menuId : undefined,
        onClick: () => (open ? close(false) : openAt('first')),
        onKeyDown: onTriggerKeyDown,
      })}
      {open && (
        <div ref={menuRef} id={menuId} role="menu" tabIndex={-1} className={`ui-popover-panel ui-popover-panel--${align} ui-menu`} onKeyDown={onMenuKeyDown}>
          {rows.map((row, i) => {
            if (row === 'separator') return <div key={`sep-${i}`} role="separator" className="ui-menu-separator" />;
            const Icon = row.icon;
            return (
              <button
                key={row.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={`ui-menu-item${row.danger ? ' ui-menu-item--danger' : ''}`}
                data-label={row.label}
                aria-keyshortcuts={row.shortcut ? ariaKeyshortcuts(row.shortcut) : undefined}
                onClick={() => select(row)}
              >
                {Icon && <Icon size={16} aria-hidden="true" />}
                <span className="ui-menu-label">{row.label}</span>
                {/* The shortcut is in aria-keyshortcuts; read aloud, the glyphs would join the name. */}
                {row.shortcut && <span aria-hidden="true"><Kbd keys={row.shortcut} variant="square" /></span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
