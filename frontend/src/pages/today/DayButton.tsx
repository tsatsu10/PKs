import { monthName, weekdayShort } from './dayLabels';

type Props = {
  day: string;
  selected: boolean;
  today: boolean;
  hasEntry: boolean;
  /** Show the weekday (the strip); the month grid's weekday row is visual only. */
  showWeekday?: boolean;
  onSelect: (day: string) => void;
};

/**
 * One day, named from its content so the visible text stays part of the name:
 * "Tue 13 October" or "Tue 13 October, has an entry".
 */
export default function DayButton({ day, selected, today, hasEntry, showWeekday = false, onSelect }: Props) {
  const wd = weekdayShort(day);
  return (
    <button
      type="button"
      className="today-day"
      aria-pressed={selected}
      aria-current={today ? 'date' : undefined}
      onClick={() => onSelect(day)}
    >
      {showWeekday ? <span className="today-day-wd">{wd}</span> : <span className="ui-visually-hidden">{wd}</span>}
      {' '}
      <span className="today-day-n">{Number(day.slice(8))}</span>
      {' '}
      <span className="ui-visually-hidden">{`${monthName(day)}${hasEntry ? ', has an entry' : ''}`}</span>
      {hasEntry && <span className="today-dot" />}
    </button>
  );
}
