/** The browser's IANA timezone, or 'UTC' when the browser can't say. */
export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * IANA zones for a picker: the browser's list, plus UTC and any `extra` zone (a stored name the
 * list may not carry, such as a legacy alias), sorted. Old browsers without the list get UTC and `extra`.
 */
export function timeZoneOptions(...extra: string[]): string[] {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    // No Intl.supportedValuesOf: offer what we know.
  }
  return [...new Set([...zones, 'UTC', ...extra.filter(Boolean)])].sort();
}
