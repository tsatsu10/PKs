import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebouncedValue } from '@mantine/hooks';
import { onlineManager } from '@tanstack/react-query';
import { CalendarClock, ListFilter, Plus, Search, SearchX, type LucideIcon } from 'lucide-react';
import { useIsMobile } from '../../breakpoints';
import Banner from '../../components/ui/Banner';
import Button from '../../components/ui/Button';
import Dialog from '../../components/ui/Dialog';
import Highlight from '../../components/ui/Highlight';
import Kbd from '../../components/ui/Kbd';
import ObjectRow, { type ObjectRowObject } from '../../components/ui/ObjectRow';
import Sheet from '../../components/ui/Sheet';
import { NAV_ICONS } from '../../constants/icons';
import { NAV_ITEMS } from '../../constants/navigation';
import { useObjectsPage, useSearchResults } from '../../data/objects';
import { emptyPayload } from '../../data/payloads';
import { isPaletteShortcut } from '../../lib/keyboard';
import { useCapture } from '../capture/CaptureContext';
import './CommandPalette.css';

interface Item {
  id: string;
  label: string;
  to: string;
  icon?: LucideIcon;
  shortcut?: string[];
  keywords?: string[];
  object?: ObjectRowObject;
  /** The title with `<b>` around the matched words, for Highlight. */
  marked?: string;
}
interface Group {
  id: string;
  label: string;
  items: Item[];
}

const RESULTS = 5;
/** The "Quick capture" command and suggestion: it opens the capture dialog. */
const CAPTURE_ID = 'nav-capture';

const navItem = (id: string, label?: string): Item => {
  const n = NAV_ITEMS.find((i) => i.id === id)!;
  return { id: `nav-${n.id}`, label: label ?? n.label, to: n.to, icon: NAV_ICONS[n.icon], shortcut: n.shortcut, keywords: n.keywords };
};
const DUE_SOON: Item = { id: 'due-soon', label: 'Due soon', to: '/objects?due=soon', icon: CalendarClock, keywords: ['due', 'soon', 'deadline', 'upcoming', 'reminders'] };
const COMMANDS: Item[] = [...NAV_ITEMS.map((n) => navItem(n.id)), DUE_SOON];
const SUGGESTED: Item[] = [navItem('newObject'), navItem('capture'), { ...navItem('today', 'Open today'), id: 'open-today' }, DUE_SOON];

const matches = (item: Item, term: string) =>
  item.label.toLowerCase().includes(term) || (item.keywords ?? []).some((k) => k.includes(term));

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Wraps each query word found in the title in `<b>`, the markup Highlight renders. */
function markTitle(title: string, term: string): string {
  const words = term.split(/\s+/).filter(Boolean).map(escapeRe);
  return words.length ? title.replace(new RegExp(`(${words.join('|')})`, 'gi'), '<b>$1</b>') : title;
}

const toObject = (row: Record<string, unknown>): ObjectRowObject => ({
  id: String(row.id),
  title: String(row.title ?? '') || 'Untitled',
  type: String(row.type ?? 'note'),
  updated_at: String(row.updated_at ?? ''),
  is_pinned: row.is_pinned === true,
});
const objectItem = (o: ObjectRowObject, term = ''): Item => ({
  id: `object-${o.id}`, label: o.title, to: `/objects/${o.id}`, object: o, marked: term ? markTitle(o.title, term) : undefined,
});

const useOnline = () => useSyncExternalStore(
  (cb) => onlineManager.subscribe(() => cb()),
  () => onlineManager.isOnline(),
);

export interface CommandPaletteProps {
  initialQuery?: string;
  onClose: () => void;
}

/**
 * The command palette: an ARIA 1.2 combobox whose listbox is always shown. Empty: recent objects
 * and suggestions. Typed: matching objects (debounced search) and commands; ">" limits it to
 * commands. Nothing found: Create is the default. Offline: commands and cached recents only.
 * A 640 px Dialog, or a large Sheet with no grabber at ≤ 768 px.
 */
export default function CommandPalette({ initialQuery = '', onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { openCapture } = useCapture();
  const mobile = useIsMobile();
  const online = useOnline();
  const baseId = useId();
  const listId = `${baseId}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(initialQuery);
  /** The active option's item id; null (or an id no longer listed) means the first option. */
  const [activeId, setActiveId] = useState<string | null>(null);

  const trimmed = query.trim();
  const commandsOnly = trimmed.startsWith('>');
  const term = (commandsOnly ? trimmed.slice(1) : trimmed).trim().toLowerCase();
  const [debounced] = useDebouncedValue(term, 150);

  const payload = useMemo(() => emptyPayload(), []);
  const recentQ = useObjectsPage(payload, 0);
  const searching = online && !commandsOnly && debounced !== '';
  // Keeps the previous results while the next keystroke's search is pending: no flicker.
  const searchQ = useSearchResults(searching ? { ...payload, search_query: debounced } : null, { keepPrevious: true });

  const groups = useMemo((): Group[] => {
    if (!trimmed) {
      const recent = (recentQ.data ?? []).slice(0, RESULTS).map((r) => objectItem(toObject(r)));
      return [
        ...(recent.length ? [{ id: 'recent', label: 'Recent', items: recent }] : []),
        { id: 'suggested', label: 'Suggested', items: SUGGESTED },
      ];
    }
    const commands = term ? COMMANDS.filter((c) => matches(c, term)) : COMMANDS;
    if (commandsOnly) return commands.length ? [{ id: 'commands', label: 'Commands', items: commands }] : [];
    const objects = searching
      ? (searchQ.data?.pages[0] ?? []).slice(0, RESULTS).map((r) => objectItem(toObject(r), debounced))
      : [];
    const raw = trimmed;
    const actions: Item[] = [
      { id: 'create', label: `Create “${raw}”`, to: `/objects/new?title=${encodeURIComponent(raw)}`, icon: Plus },
      ...(online ? [{ id: 'search-everything', label: `Search everything for “${raw}”`, to: `/search?q=${encodeURIComponent(raw)}`, icon: Search }] : []),
      { id: 'filter-objects', label: `Filter All objects by “${raw}”`, to: `/objects?q=${encodeURIComponent(raw)}`, icon: ListFilter },
    ];
    return [
      ...(objects.length ? [{ id: 'objects', label: 'Objects', items: objects }] : []),
      ...(commands.length ? [{ id: 'commands', label: 'Commands', items: commands }] : []),
      { id: 'actions', label: 'Actions', items: actions },
    ];
  }, [trimmed, term, debounced, commandsOnly, searching, online, recentQ.data, searchQ.data]);

  const items = groups.flatMap((g) => g.items);
  // Only the Actions group: either the search has settled with nothing, or ">…" matched nothing.
  const settled = !searching || (debounced === term && !searchQ.isPending && !searchQ.isPlaceholderData);
  const noResults = trimmed !== '' && settled && (commandsOnly ? items.length === 0 : groups.length === 1);

  // Objects were never searched offline, so "no matches" would be untrue.
  const offlineTyped = !online && !commandsOnly;

  // The active option follows its item when results land or reorder; it falls back to the first
  // only when that item is gone. Typing a new query starts again from the first.
  const found = activeId === null ? -1 : items.findIndex((i) => i.id === activeId);
  const active = found >= 0 ? found : 0;
  const setActive = (index: number) => setActiveId(items[index]?.id ?? null);
  const optionId = (i: number) => `${baseId}-option-${i}`;

  useEffect(() => {
    document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
  });

  const run = (item: Item | undefined) => {
    if (!item) return;
    onClose();
    if (item.id === CAPTURE_ID) {
      // Quick capture is a dialog over this page (/quick stays as a route). Open it once the
      // palette has closed and given focus back, so closing the capture returns focus there too.
      setTimeout(openCapture, 0);
      return;
    }
    navigate(item.to);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (isPaletteShortcut(e)) {
      e.preventDefault();
      onClose();
      return;
    }
    const n = items.length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      setActive((active + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      setActive((active - 1 + n) % n);
    } else if (e.key === 'Enter' && n) {
      e.preventDefault();
      run(items[active]);
    }
  };

  let index = -1;
  const body = (
    <>
      <div className="app-palette-field">
        <Search size={20} aria-hidden="true" />
        <input
          ref={inputRef}
          className="app-palette-input"
          type="text"
          role="combobox"
          aria-label="Search or run a command"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={items.length ? optionId(active) : undefined}
          autoComplete="off"
          spellCheck={false}
          placeholder="Search, or type > for commands"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveId(null); }}
          onKeyDown={onKeyDown}
        />
        {mobile ? (
          <Button variant="ghost" size="sm" onClick={onClose}>Cancel</Button>
        ) : (
          <span aria-hidden="true"><Kbd keys={['Esc']} /></span>
        )}
      </div>
      {!online && (
        <Banner tone="offline" className="app-palette-banner">
          You&apos;re offline. Showing commands and recent objects saved on this device.
        </Banner>
      )}
      <div className="app-palette-list">
        {noResults && (
          <div className="app-palette-empty">
            <SearchX size={24} aria-hidden="true" />
            {offlineTyped ? (
              <p className="app-palette-empty-title">Search needs a connection. Showing commands only.</p>
            ) : (
              <>
                <p className="app-palette-empty-title">No matches for “{commandsOnly ? term : trimmed}”</p>
                <p className="app-palette-muted">Check the spelling, or try fewer words.</p>
              </>
            )}
          </div>
        )}
        <div id={listId} role="listbox" aria-label="Results">
          {groups.map((g) => (
            <div key={g.id} role="group" aria-labelledby={`${baseId}-${g.id}`}>
              <div role="presentation" id={`${baseId}-${g.id}`} className="app-palette-label">{g.label}</div>
              {g.items.map((item) => {
                index += 1;
                const i = index;
                const Icon = item.icon;
                return (
                  // Options are chosen with the keyboard through the combobox (aria-activedescendant); a click is the pointer path.
                  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/interactive-supports-focus
                  <div
                    key={item.id}
                    id={optionId(i)}
                    role="option"
                    aria-selected={i === active}
                    className="app-palette-option"
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => { if (i !== active) setActive(i); }}
                    onClick={() => run(item)}
                  >
                    {item.object ? (
                      <ObjectRow object={item.object} size="sm" titleContent={item.marked ? <Highlight text={item.marked} /> : undefined} />
                    ) : (
                      <>
                        {Icon && <Icon size={18} aria-hidden="true" className="app-palette-icon" />}
                        <span className="app-palette-option-label">{item.label}</span>
                        {item.shortcut && <span aria-hidden="true"><Kbd keys={item.shortcut} /></span>}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        {!trimmed && <p className="app-palette-muted app-palette-tip">Type &gt; to show commands only</p>}
      </div>
      <div className="ui-visually-hidden" role="status">{trimmed ? `${items.length} results` : ''}</div>
      {!mobile && <p className="app-palette-muted app-palette-footer">↑↓ move · ↵ open · Esc close</p>}
    </>
  );

  const shared = { open: true, onClose, title: 'Command palette', titleHidden: true, className: 'app-palette', initialFocusRef: inputRef };
  return mobile ? (
    <Sheet {...shared} detent="large" grabber={false}>{body}</Sheet>
  ) : (
    <Dialog {...shared} size="palette">{body}</Dialog>
  );
}
