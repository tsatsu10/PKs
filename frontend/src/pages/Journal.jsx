import { useState, useEffect, useMemo, useRef, useId } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { useNotifyError } from '../lib/useNotifyError';
import { browserTimeZone } from '../lib/timezone';
import { addDays, dayKey, keyDate, shortDate } from '../lib/homeDates';
import { useToast } from '../components/ui/Toaster';
import QueryError from '../components/QueryError';
import TypeMark from '../components/TypeMark';
import Button from '../components/ui/Button';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Textarea } from '../components/ui/Input';
import Page from '../components/ui/Page';
import SegmentedControl from '../components/ui/SegmentedControl';
import { useSetCrumb } from '../features/shell/CrumbContext';
import { useJournalMonth, useJournalDay, invalidateJournal } from '../data/journal';
import DayStrip, { STRIP_DAYS } from './today/DayStrip';
import MonthGrid from './today/MonthGrid';
import TodaySide from './today/TodaySide';
import { dayLabel, daysInMonth } from './today/dayLabels';
import './Journal.css';

const VIEWS = [{ value: 'days', label: 'Days' }, { value: 'month', label: 'Month' }];
/** Where the selected day sits in a fresh strip: six days back, three ahead (board 19). */
const STRIP_LEAD = 6;

const monthOf = (day) => `${day.slice(0, 7)}-01`;
function shiftMonth(first, n) {
  const [y, m] = first.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
}

/**
 * Today (board 19): a ten-day strip (or the month grid), the selected day's plain-text entry with
 * an explicit Save, and a side card of what is due and what changed today.
 */
export default function Journal() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const userId = user?.id ?? null;
  const tz = user?.timezone || browserTimeZone();
  const today = dayKey(new Date(), tz);

  const [view, setView] = useState('days');
  const [selected, setSelected] = useState(today);
  const [stripStart, setStripStart] = useState(() => addDays(today, -STRIP_LEAD));
  const [month, setMonth] = useState(() => monthOf(today));
  const [content, setContent] = useState('');
  /** The entry as last loaded or saved, to tell whether the textarea holds unsaved edits. */
  const [baseline, setBaseline] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  /** What to do once the user agrees to drop unsaved text. */
  const [pendingAction, setPendingAction] = useState(null);
  const headingId = useId();

  const stripQ = useJournalMonth(userId, stripStart, addDays(stripStart, STRIP_DAYS - 1));
  const monthQ = useJournalMonth(view === 'month' ? userId : null, month, addDays(month, daysInMonth(month) - 1));
  const stripDates = useMemo(() => new Set(stripQ.data ?? []), [stripQ.data]);
  const monthDates = useMemo(() => new Set(monthQ.data ?? []), [monthQ.data]);

  const dayQ = useJournalDay(userId, selected);
  // Top bar: "Today / Tue 13 Oct 2026".
  useSetCrumb(`${shortDate(keyDate(selected), 'UTC')} ${selected.slice(0, 4)}`);

  // Seed the editable copy once per day, when its first load arrives, never on a later refetch
  // (including the one after Save): that must not wipe what the user typed.
  const seededRef = useRef(null);
  useEffect(() => {
    if (!dayQ.isSuccess || seededRef.current === selected) return;
    seededRef.current = selected;
    setContent(dayQ.data?.content ?? '');
    setBaseline(dayQ.data?.content ?? '');
  }, [selected, dayQ.data, dayQ.isSuccess]);

  function openDay(day) {
    setSelected(day);
    setContent('');
    setBaseline('');
    setError('');
    seededRef.current = null;
    setView('days');
    if (day < stripStart || day > addDays(stripStart, STRIP_DAYS - 1)) setStripStart(addDays(day, -STRIP_LEAD));
  }

  /** Run `action` now, or after the user agrees to drop unsaved text. */
  const guard = (action) => {
    if (content !== baseline) setPendingAction(() => action);
    else action();
  };

  function selectDay(day) {
    if (day === selected) setView('days');
    else guard(() => openDay(day));
  }

  function goToday() {
    const go = () => {
      if (today !== selected) openDay(today);
      setView('days');
      setStripStart(addDays(today, -STRIP_LEAD));
      setMonth(monthOf(today));
    };
    // Staying on today's entry loses nothing: no need to ask.
    if (today === selected) go();
    else guard(go);
  }

  function changeView(next) {
    if (next === 'month') setMonth(monthOf(selected));
    setView(next);
  }

  async function handleSave() {
    if (!userId) return;
    setError('');
    setSaving(true);
    try {
      const { error: err } = await supabase.from('journal_entries').upsert(
        { user_id: userId, entry_date: selected, content: content.trim(), updated_at: new Date().toISOString() },
        { onConflict: 'user_id,entry_date' },
      );
      if (err) throw err;
      setBaseline(content);
      await invalidateJournal(queryClient);
      addToast('success', 'Entry saved');
    } catch (err) {
      setError(notifyError(err, 'Failed to save'));
    } finally {
      setSaving(false);
    }
  }

  if (!user) return null;

  return (
    <Page
      title="Today"
      titleHidden
      width="wide"
      className="today"
      actions={(
        <>
          <Button size="sm" onClick={goToday}>Today</Button>
          <SegmentedControl label="Calendar view" size="sm" value={view} onChange={changeView} options={VIEWS} />
        </>
      )}
    >
      {view === 'month' ? (
        <MonthGrid
          month={month}
          selected={selected}
          today={today}
          entryDates={monthDates}
          loading={monthQ.isPending}
          onShiftMonth={(n) => setMonth((m) => shiftMonth(m, n))}
          onSelect={selectDay}
        />
      ) : (
        <DayStrip
          start={stripStart}
          selected={selected}
          today={today}
          entryDates={stripDates}
          onShift={(n) => setStripStart((s) => addDays(s, n))}
          onSelect={selectDay}
        />
      )}

      <div className="today-layout">
        <section className="today-editor" aria-labelledby={headingId}>
          <div className="today-editor-head">
            <TypeMark type="daily" size={36} />
            <Button variant="primary" onClick={handleSave} disabled={saving || !dayQ.isSuccess}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
          <h2 id={headingId} className="today-date">{dayLabel(selected)}</h2>
          {error && <div className="ui-page-error" role="alert">{error}</div>}
          {dayQ.error ? (
            <QueryError what="the entry" error={dayQ.error} onRetry={() => dayQ.refetch()} />
          ) : !dayQ.isSuccess ? (
            <p className="today-muted">Loading…</p>
          ) : (
            <Textarea
              className="today-entry"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your note for this day…"
              rows={16}
              aria-label="Journal entry"
            />
          )}
        </section>
        <TodaySide userId={userId} today={today} tz={tz} />
      </div>

      <ConfirmDialog
        open={pendingAction !== null}
        danger
        title="Discard your changes?"
        message="Your entry for this day hasn't been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        onConfirm={() => { const action = pendingAction; setPendingAction(null); action?.(); }}
        onCancel={() => setPendingAction(null)}
      />
    </Page>
  );
}
