import { useMediaQuery } from '@mantine/hooks';
import { altKey, modKey } from '../../lib/keyboardMap';

const PLATFORM_KEYS: Record<string, string> = { mod: modKey, alt: altKey, shift: '⇧' };
import './Kbd.css';

export interface KbdProps {
  keys: string[];
  /** 'square': 22 px single-key boxes, as in menus. */
  variant?: 'default' | 'square';
}

/** Keyboard shortcut hint. Hidden on touch screens, where it can't be used. */
export default function Kbd({ keys, variant = 'default' }: KbdProps) {
  const coarse = useMediaQuery('(pointer: coarse)', false, { getInitialValueInEffect: false });
  if (coarse) return null;
  const cls = variant === 'square' ? 'ui-kbd ui-kbd--square' : 'ui-kbd';
  return (
    <span className="ui-kbd-group">
      {keys.map((k, i) => (
        <kbd key={`${k}-${i}`} className={cls}>{PLATFORM_KEYS[k] ?? k}</kbd>
      ))}
    </span>
  );
}
