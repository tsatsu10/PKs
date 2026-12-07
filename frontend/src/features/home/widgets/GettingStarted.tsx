import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X } from 'lucide-react';
import Button from '../../../components/ui/Button';
import IconButton from '../../../components/ui/IconButton';
import ProgressBar from '../../../components/ui/ProgressBar';
import { useOnboardingProgress } from '../../../lib/onboardingProgress';
import { useCapture } from '../../capture/CaptureContext';

/** Device preference: the checklist was hidden. */
const DISMISSED_KEY = 'pks-onboarding-dismissed';

const readDismissed = () => {
  try { return localStorage.getItem(DISMISSED_KEY) === 'true'; } catch { return false; }
};

type Step = { id: 'capture' | 'organise' | 'prompt'; title: string; hint: string; to?: string };
const STEPS: Step[] = [
  { id: 'capture', title: 'Capture', hint: 'Save your first note or link' },
  { id: 'organise', title: 'Organise', hint: 'Add a domain to group your notes', to: '/settings/domains-tags' },
  { id: 'prompt', title: 'Run a prompt', hint: 'Run a saved prompt on a note', to: '/prompts' },
];

/**
 * Getting started: Capture, Organise, Run a prompt. Compact in Home's header (board 02), tall beside
 * the first-run hero (board 11). Hidden once dismissed, until its data loads, and when every step is done.
 */
export default function GettingStarted({ variant }: { variant: 'compact' | 'tall' }) {
  const progress = useOnboardingProgress();
  const { openCapture } = useCapture();
  const [dismissed, setDismissed] = useState(readDismissed);
  const done = STEPS.filter((s) => progress[s.id]).length;
  // Not before the steps are known: no "0 of 3" while the count and domains load.
  if (dismissed || !progress.ready || done === STEPS.length) return null;

  const dismiss = () => {
    try { localStorage.setItem(DISMISSED_KEY, 'true'); } catch { /* ignore */ }
    setDismissed(true);
  };
  const current = STEPS.find((s) => !progress[s.id])?.id;

  const steps = (
    <ol className="home-steps-list">
      {STEPS.map((s, i) => {
        const isDone = progress[s.id];
        const label = (
          <>
            <span className="home-step-mark" aria-hidden="true">{isDone ? <Check size={14} /> : i + 1}</span>
            <span className="home-step-text">
              <span className="home-step-title">{s.title}</span>
              {variant === 'tall' && <span className="home-step-hint">{s.hint}</span>}
            </span>
            {isDone && <span className="ui-visually-hidden"> (done)</span>}
          </>
        );
        const cls = `home-step${isDone ? ' home-step--done' : ''}${s.id === current ? ' home-step--current' : ''}`;
        return (
          <li key={s.id}>
            {s.to ? (
              <Link to={s.to} className={cls}>{label}</Link>
            ) : (
              <button type="button" className={cls} onClick={openCapture}>{label}</button>
            )}
          </li>
        );
      })}
    </ol>
  );

  if (variant === 'compact') {
    return (
      <section className="home-steps home-steps--compact" aria-label="Getting started">
        <p className="home-steps-heading">
          <span>Getting started</span>
          <span aria-hidden="true"> · </span>
          <span>{`${done} of 3`}</span>
        </p>
        {steps}
        <IconButton label="Hide getting started" icon={X} iconSize={16} className="home-steps-close" onClick={dismiss} />
      </section>
    );
  }

  return (
    <section className="ui-card home-steps home-steps--tall" aria-labelledby="home-steps-title">
      <h2 id="home-steps-title" className="ui-card-title">Getting started</h2>
      <p className="home-muted">{`${done} of 3 done`}</p>
      <ProgressBar label="Getting started" value={(done / 3) * 100} valueText={`${done} of 3 done`} />
      {steps}
      <Button size="sm" variant="ghost" className="home-steps-hide" onClick={dismiss}>Hide checklist</Button>
    </section>
  );
}
