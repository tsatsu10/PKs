import { useState, useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { useNotifyError } from '../lib/useNotifyError';
import { useToast } from '../components/ui/Toaster';
import QueryError from '../components/QueryError';
import { useSetCrumb } from '../features/shell/CrumbContext';
import { useJournalMonth, useJournalDay, invalidateJournal } from '../data/journal';
import './Journal.css';
import Button from '../components/ui/Button';
import Page from '../components/ui/Page';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getDaysInMonth(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const days = [];
  for (let d = 1; d <= last.getDate(); d++) days.push(d);
  const startWeekday = first.getDay();
  return { days, startWeekday, lastDate: last.getDate() };
}

export default function Journal() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const queryClient = useQueryClient();
  const notifyError = useNotifyError();
  const [view, setView] = useState('calendar'); // 'calendar' | 'entry'
  const [year, setYear] = useState(() => new Date().getFullYear());
  const [month, setMonth] = useState(() => new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState(null); // YYYY-MM-DD
  // entry state kept in sync with loaded row; content is the editable copy
  const [entry, setEntry] = useState(null); // eslint-disable-line no-unused-vars -- used for reset/sync
  const [content, setContent] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const { days, startWeekday } = useMemo(() => getDaysInMonth(year, month), [year, month]);
  const startStr = formatDateKey(new Date(year, month, 1));
  const endStr = formatDateKey(new Date(year, month + 1, 0));

  const monthQ = useJournalMonth(user?.id ?? null, startStr, endStr);
  const entryDates = useMemo(() => new Set(monthQ.data ?? []), [monthQ.data]);
  const loadingDates = monthQ.isPending;

  const dayQ = useJournalDay(user?.id ?? null, view === 'entry' ? selectedDate : null);
  // The top bar reads "Today / <date>" while a day is open.
  useSetCrumb(view === 'entry' ? selectedDate : null);
  const loadingEntry = dayQ.isPending;

  // Seed the editable copy only when the date changes or the first successful load for that
  // date arrives — never on later data changes (a refetch must not wipe what the user typed).
  const seededRef = useRef(null);
  useEffect(() => {
    if (view !== 'entry' || !selectedDate || !dayQ.isSuccess) return;
    const data = dayQ.data ?? null;
    const seedKey = `${selectedDate}|${data?.id ?? 'none'}`;
    if (seededRef.current === seedKey) return;
    seededRef.current = seedKey;
    setEntry(data);
    setContent(data?.content ?? '');
  }, [view, selectedDate, dayQ.data, dayQ.isSuccess]);

  function goPrevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else setMonth((m) => m - 1);
  }

  function goNextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else setMonth((m) => m + 1);
  }

  function handleDayClick(dateStr) {
    setSelectedDate(dateStr);
    setView('entry');
  }

  async function handleSaveEntry() {
    if (!user?.id || !selectedDate) return;
    setError('');
    setSaving(true);
    try {
      const { error: err } = await supabase.from('journal_entries').upsert(
        {
          user_id: user.id,
          entry_date: selectedDate,
          content: content.trim(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,entry_date' }
      );
      if (err) throw err;
      await invalidateJournal(queryClient);
      addToast('success', 'Entry saved');
    } catch (err) {
      setError(notifyError(err, 'Failed to save'));
    } finally {
      setSaving(false);
    }
  }

  function backToCalendar() {
    setView('calendar');
    setSelectedDate(null);
    setEntry(null);
    setContent('');
    seededRef.current = null;
  }

  const monthLabel = useMemo(() => new Date(year, month).toLocaleString('default', { month: 'long', year: 'numeric' }), [year, month]);

  if (!user) return null;

  if (view === 'entry') {
    return (
      <Page title="Journal" className="journal-page">
        <header className="journal-header">
          <div className="journal-header-actions">
            <Button className="journal-back-btn" onClick={backToCalendar}>
              ‹ Back to calendar
            </Button>
            <Button variant="primary" onClick={handleSaveEntry} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        </header>
        {error && <div className="ui-page-error" role="alert">{error}</div>}
        <div className="journal-entry-block">
          <h2 className="journal-entry-date-title">{selectedDate && new Date(selectedDate + 'T12:00:00').toLocaleDateString('default', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</h2>
          {dayQ.error ? (
            <QueryError what="the entry" error={dayQ.error} onRetry={() => dayQ.refetch()} />
          ) : loadingEntry ? (
            <p className="journal-muted">Loading…</p>
          ) : (
            <textarea
              className="journal-entry-textarea"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your journal entry for this day…"
              rows={14}
              aria-label="Journal entry"
            />
          )}
        </div>
      </Page>
    );
  }

  const blankStart = Array.from({ length: startWeekday }, (_, i) => i);

  const todayStr = formatDateKey(new Date());
  const isViewingCurrentMonth = year === new Date().getFullYear() && month === new Date().getMonth();

  return (
    <Page title="Journal" className="journal-page">
      <header className="journal-header">
        {!loadingDates && entryDates.size > 0 && (
          <span className="journal-header-meta">{entryDates.size} {entryDates.size === 1 ? 'entry' : 'entries'} this month</span>
        )}
      </header>

      <div className="journal-calendar-card">
        <div className="journal-calendar-nav">
          <Button className="journal-nav-btn" onClick={goPrevMonth} aria-label="Previous month">
            ‹
          </Button>
          <h2 className="journal-calendar-title">{monthLabel}</h2>
          <Button className="journal-nav-btn" onClick={goNextMonth} aria-label="Next month">
            ›
          </Button>
        </div>
        {isViewingCurrentMonth && (
          <Button
            className="journal-today-btn"
            onClick={() => handleDayClick(todayStr)}
          >
            Today
          </Button>
        )}

        {loadingDates ? (
          <p className="journal-muted journal-loading">Loading…</p>
        ) : (
          // A labelled group of day buttons, not an ARIA grid: a grid needs rows and arrow-key
          // navigation. The weekday row is visual only; each day's name carries its weekday.
          <div className="journal-calendar-grid" role="group" aria-label={`Calendar for ${monthLabel}`}>
            {WEEKDAYS.map((wd) => (
              <div key={wd} className="journal-calendar-cell journal-calendar-head" aria-hidden="true">
                {wd}
              </div>
            ))}
            {blankStart.map((i) => (
              <div key={`blank-${i}`} className="journal-calendar-cell journal-calendar-blank" aria-hidden="true" />
            ))}
            {days.map((d) => {
              const date = new Date(year, month, d);
              const dateStr = formatDateKey(date);
              const weekday = date.toLocaleString('default', { weekday: 'long' });
              const hasEntry = entryDates.has(dateStr);
              const isToday = dateStr === todayStr;
              return (
                <button
                  key={d}
                  type="button"
                  className={`journal-calendar-cell journal-calendar-day ${hasEntry ? 'has-entry' : ''} ${isToday ? 'today' : ''}`}
                  onClick={() => handleDayClick(dateStr)}
                  aria-label={`${weekday} ${d} ${monthLabel}${hasEntry ? ', has entry' : ''}`}
                  aria-current={isToday ? 'date' : undefined}
                >
                  <span className="journal-day-num">{d}</span>
                  {hasEntry && <span className="journal-day-dot" aria-hidden />}
                </button>
              );
            })}
          </div>
        )}

        <p className="journal-legend">Click a date to write. Dots show days with entries.</p>
      </div>
    </Page>
  );
}
