import { useEffect, useState } from 'react';
import { onlineManager } from '@tanstack/react-query';
import Banner from './ui/Banner';

type State = 'online' | 'offline' | 'back';

/** App-wide connection banner. Queries pause while offline and resume on reconnect. */
export default function OfflineBanner() {
  const [state, setState] = useState<State>(() => (onlineManager.isOnline() ? 'online' : 'offline'));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = onlineManager.subscribe((isOnline) => {
      clearTimeout(timer);
      if (!isOnline) { setState('offline'); return; }
      setState((prev) => (prev === 'offline' ? 'back' : prev));
      timer = setTimeout(() => setState('online'), 3000);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, []);
  if (state === 'online') return null;
  return (
    <Banner tone={state === 'offline' ? 'offline' : 'online'}>
      {state === 'offline' ? "You're offline. Showing saved data." : 'Back online.'}
    </Banner>
  );
}
