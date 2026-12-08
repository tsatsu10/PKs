import { ChevronLeft, ChevronRight } from 'lucide-react';
import IconButton from '../../components/ui/IconButton';
import DayButton from './DayButton';
import { dayRange } from './dayLabels';

export const STRIP_DAYS = 10;

type Props = {
  /** First day shown (YYYY-MM-DD). */
  start: string;
  selected: string;
  today: string;
  entryDates: Set<string>;
  onShift: (days: number) => void;
  onSelect: (day: string) => void;
};

/** Ten days with ‹ › to page by ten. A dot marks a day with an entry. */
export default function DayStrip({ start, selected, today, entryDates, onShift, onSelect }: Props) {
  return (
    <div className="today-strip">
      <IconButton label={`Previous ${STRIP_DAYS} days`} icon={ChevronLeft} iconSize={16} onClick={() => onShift(-STRIP_DAYS)} />
      <div className="today-days" role="group" aria-label="Days">
        {dayRange(start, STRIP_DAYS).map((day) => (
          <DayButton key={day} day={day} showWeekday selected={day === selected} today={day === today} hasEntry={entryDates.has(day)} onSelect={onSelect} />
        ))}
      </div>
      <IconButton label={`Next ${STRIP_DAYS} days`} icon={ChevronRight} iconSize={16} onClick={() => onShift(STRIP_DAYS)} />
    </div>
  );
}
