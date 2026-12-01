import { useState, useSyncExternalStore } from 'react';
import { subscribeUpdate, isUpdateAvailable, applyUpdate } from '../lib/pwaUpdate';
import Button from './ui/Button';
import Banner from './ui/Banner';

/** Board 38's update banner, at the bottom, when a new app version is ready; reloads only on request. */
export default function UpdatePrompt() {
  const available = useSyncExternalStore(subscribeUpdate, isUpdateAvailable, isUpdateAvailable);
  const [dismissed, setDismissed] = useState(false);
  if (!available || dismissed) return null;
  return (
    <div className="update-prompt">
      <Banner
        tone="update"
        action={<Button variant="ghost" size="sm" onClick={applyUpdate}>Reload</Button>}
        onDismiss={() => setDismissed(true)}
      >
        A new version of PKS is ready.
      </Banner>
    </div>
  );
}
