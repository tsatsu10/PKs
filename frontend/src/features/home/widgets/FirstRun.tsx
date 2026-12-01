import { Link } from 'react-router-dom';
import { Plus, Sparkles } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Kbd from '../../../components/ui/Kbd';
import { useCapture } from '../../capture/CaptureContext';
import GettingStarted from './GettingStarted';

/** Home with no objects yet (board 11 / M15): the capture hero and the tall checklist. */
export default function FirstRun() {
  const { openCapture } = useCapture();
  return (
    <div className="home-first-run">
      <section className="ui-card home-hero" aria-labelledby="home-hero-title">
        <Sparkles size={24} aria-hidden="true" className="home-hero-icon" />
        <h2 id="home-hero-title" className="home-hero-title">Capture your first thought</h2>
        <p className="home-hero-text">Anything: an idea, a link, a quote. You can sort it later.</p>
        <div className="home-hero-actions">
          <Button variant="primary" size="lg" onClick={openCapture}>
            <Plus size={16} aria-hidden="true" />Capture something
          </Button>
          <Link to="/settings/data/import" className="home-hero-import">or Import notes</Link>
        </div>
        <Kbd keys={['mod', 'shift', 'Q']} />
      </section>
      <GettingStarted variant="tall" />
    </div>
  );
}
