import { useState, useSyncExternalStore } from 'react';
import { subscribeUpdate, isUpdateAvailable, applyUpdate } from '../lib/pwaUpdate';
import Button from './ui/Button';
import Banner from './ui/Banner';

/** Bottom bar shown when a new app version is ready; reloads only on request. */
export default function UpdatePrompt() {
  const available = useSyncExternalStore(subscribeUpdate, isUpdateAvailable, isUpdateAvailable);
  const [dismissed, setDismissed] = useState(false);
  if (!available || dismissed) return null;
  return (
    <div className="update-prompt">
      <Banner
        tone="update"
        action={(
          <>
            <Button variant="primary" size="sm" onClick={applyUpdate}>Reload</Button>
            <Button size="sm" onClick={() => setDismissed(true)}>Later</Button>
          </>
        )}
      >
        A new version of PKS is available.
      </Banner>
    </div>
  );
}
