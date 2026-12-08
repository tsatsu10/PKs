import { ChevronLeft, ChevronRight } from 'lucide-react';
import IconButton from '../../components/ui/IconButton';
import { keyDate } from '../../lib/homeDates';
import DayButton from './DayButton';
import { dayRange, daysInMonth, monthLabel } from './dayLabels';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

type Props = {
  /** The month's first day (YYYY-MM-01). */
  month: string;
  selected: string;
  today: string;
  entryDates: Set<string>;
  loading: boolean;
  onShiftMonth: (months: number) => void;
  onSelect: (day: string) => void;
};

/** The month view: a labelled group of day buttons under a visual weekday row. */
export default function MonthGrid({ month, selected, today, entryDates, loading, onShiftMonth, onSelect }: Props) {
  const label = monthLabel(month);
  const blanks = keyDate(month).getUTCDay();
  return (
    <div className="today-month">
      <div className="today-month-nav">
        <IconButton label="Previous month" icon={ChevronLeft} iconSize={16} onClick={() => onShiftMonth(-1)} />
        <h2 className="today-month-title">{label}</h2>
        <IconButton label="Next month" icon={ChevronRight} iconSize={16} onClick={() => onShiftMonth(1)} />
      </div>
      {loading ? (
        <p className="today-muted">Loading…</p>
      ) : (
        // Not an ARIA grid (that needs rows and arrow keys): the weekday row is visual only and
        // each day's name carries its weekday.
        <div className="today-month-grid" role="group" aria-label={`Calendar for ${label}`}>
          {WEEKDAYS.map((wd) => <div key={wd} className="today-month-head" aria-hidden="true">{wd}</div>)}
          {Array.from({ length: blanks }, (_, i) => <div key={`blank-${i}`} aria-hidden="true" />)}
          {dayRange(month, daysInMonth(month)).map((day) => (
            <DayButton key={day} day={day} selected={day === selected} today={day === today} hasEntry={entryDates.has(day)} onSelect={onSelect} />
          ))}
        </div>
      )}
    </div>
  );
}
