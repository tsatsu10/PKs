import Card from '../../../components/ui/Card';
import RadioGroup from '../../../components/ui/Radio';
import { useTheme } from '../../../context/ThemeContext';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

const THEMES = [
  { value: 'dark', label: 'Dark' },
  { value: 'light', label: 'Light' },
  { value: 'system', label: 'System' },
];

/** Theme: dark, light or system, as one radio group. */
export default function AppearanceSection() {
  const { theme, setTheme } = useTheme() as { theme: string; setTheme: (t: string) => void };
  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.appearance}</h2>

      <Card className="settings-card settings-theme">
        <RadioGroup legend="Theme" name="theme" value={theme} onChange={setTheme} options={THEMES} />
        <p className="settings-desc">System follows your device.</p>
      </Card>
    </div>
  );
}
