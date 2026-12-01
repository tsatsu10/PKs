/** 'overdue' before today, 'soon' within 7 days, otherwise 'later'. */
export function dueState(dueAt) {
  const due = new Date(dueAt);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const days = Math.ceil((due - today) / (1000 * 60 * 60 * 24));
  if (days < 0) return 'overdue';
  if (days <= 7) return 'soon';
  return 'later';
}

/** "Fri 16 Oct"-style short date; the year only when it isn't this year. */
export function formatDueLabel(dueAt) {
  if (!dueAt) return '';
  const due = new Date(dueAt);
  const y = due.getFullYear() !== new Date().getFullYear();
  return due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(y ? { year: 'numeric' } : {}) });
}
