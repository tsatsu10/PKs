import { useEffect, useState } from 'react';

/** An on-screen keyboard shrinks the visual viewport; a browser toolbar sliding away doesn't by this much. */
const KEYBOARD_MIN_PX = 150;

/** Height × scale: pinch-zoom shrinks the visual viewport too, but only a keyboard shrinks this. */
function keyboardOpen(): boolean {
  const viewport = typeof window === 'undefined' ? null : window.visualViewport;
  return !!viewport && viewport.height * (viewport.scale || 1) < window.innerHeight - KEYBOARD_MIN_PX;
}

/** True while an on-screen keyboard is up, so fixed bottom bars can get out of its way. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(keyboardOpen);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => setOpen(keyboardOpen());
    viewport.addEventListener('resize', update);
    return () => viewport.removeEventListener('resize', update);
  }, []);
  return open;
}

/**
 * Whether a fixed bar should get out of the keyboard's way. `held`: a sheet or dialog opened from
 * the bar is up (its scrim covers the bar). The bar then stays mounted, and stays until the keyboard
 * goes after the sheet closes, so the sheet can give focus back to the button that opened it.
 */
export function useHiddenForKeyboard(held: boolean): boolean {
  const keyboardOpen = useKeyboardOpen();
  const [kept, setKept] = useState(held);
  if (held && !kept) setKept(true);
  if (!held && kept && !keyboardOpen) setKept(false);
  return keyboardOpen && !held && !kept;
}
