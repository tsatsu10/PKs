import { useLayoutEffect } from 'react';

/**
 * Puts `className` on <html> while `on`. The mobile bars and the object toolbar say they are shown
 * this way, so the page's bottom room (`--mobile-nav-offset`) follows them without `:has()`.
 * A layout effect: the room is right in the first painted frame.
 */
export function useRootClass(className: string, on: boolean) {
  useLayoutEffect(() => {
    if (!on) return undefined;
    const { classList } = document.documentElement;
    classList.add(className);
    return () => classList.remove(className);
  }, [className, on]);
}
