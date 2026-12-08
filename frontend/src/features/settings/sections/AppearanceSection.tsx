import ThemePicker from '../../../components/ThemePicker';
import Card from '../../../components/ui/Card';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

/** Theme: light, dark or system. */
export default function AppearanceSection() {
  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.appearance}</h2>

      <Card as="section" title="Theme" className="settings-card">
        <p className="settings-desc">Choose light, dark, or system theme.</p>
        <ThemePicker />
      </Card>
    </div>
  );
}
