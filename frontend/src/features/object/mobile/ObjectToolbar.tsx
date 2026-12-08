import { useRef, useState, type KeyboardEvent, type Ref } from 'react';
import { Info, Link2, Share, Sparkles, type LucideIcon } from 'lucide-react';
import { useHiddenForKeyboard } from '../../shell/useKeyboardOpen';
import { useRootClass } from '../../shell/useRootClass';
import { ariaKeyshortcuts } from '../../../lib/keyboardMap';
import '../../../components/ui/NavItem.css';
import './ObjectMobile.css';

type Props = {
  /** Links out plus backlinks: "Links 2". */
  linkCount: number;
  onLinks: () => void;
  /** The owner's: Run a prompt. */
  onAi?: () => void;
  /** The AI tool itself: the AI sheet gives focus back to it when it closes. */
  aiRef?: Ref<HTMLButtonElement>;
  /** The owner's. */
  onShare?: () => void;
  onDetails: () => void;
  /** One of its sheets (or Share, or More's) is open: stay mounted for focus to come back. */
  held?: boolean;
};

type Tool = { id: string; label: string; icon: LucideIcon; onClick: () => void; ref?: Ref<HTMLButtonElement>; keys?: string };

/** Run a prompt's shortcut (useRunPrompt), named as desktop's Run prompt names it. */
const RUN_PROMPT_KEYS = ariaKeyshortcuts(['mod', 'shift', 'R']);

const MOVES: Record<string, (at: number, n: number) => number> = {
  ArrowRight: (at, n) => (at + 1) % n,
  ArrowLeft: (at, n) => (at - 1 + n) % n,
  Home: () => 0,
  End: (_, n) => n - 1,
};

/**
 * The object page's floating toolbar at ≤ 768 px (mobile-inventory §1.5, M04): a 281 × 58 pill
 * of Links, AI, Share and Details, each opening a sheet. It stands in for the side panel, and
 * gets out of the way while the on-screen keyboard is up (not while one of its sheets is open). One tab stop; arrows move between tools.
 */
export default function ObjectToolbar({ linkCount, onLinks, onAi, aiRef, onShare, onDetails, held = false }: Props) {
  const hidden = useHiddenForKeyboard(held);
  useRootClass('pks-object-toolbar', !hidden);
  const [active, setActive] = useState(0);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const tools: Tool[] = [
    { id: 'links', label: `Links ${linkCount}`, icon: Link2, onClick: onLinks },
    ...(onAi ? [{ id: 'ai', label: 'AI', icon: Sparkles, onClick: onAi, ref: aiRef, keys: RUN_PROMPT_KEYS }] : []),
    ...(onShare ? [{ id: 'share', label: 'Share', icon: Share, onClick: onShare }] : []),
    { id: 'details', label: 'Details', icon: Info, onClick: onDetails },
  ];
  if (hidden) return null;
  const current = Math.min(active, tools.length - 1);

  const onKeyDown = (e: KeyboardEvent, at: number) => {
    const move = MOVES[e.key];
    if (!move) return;
    e.preventDefault();
    const next = move(at, tools.length);
    setActive(next);
    buttons.current[next]?.focus();
  };

  return (
    <div role="toolbar" aria-label="Object" className="mobile-tabbar object-toolbar">
      {tools.map(({ id, label, icon: Icon, onClick, ref, keys }, i) => (
        <button
          key={id}
          ref={(el) => {
            buttons.current[i] = el;
            if (typeof ref === 'function') ref(el);
            else if (ref) ref.current = el;
          }}
          type="button"
          className="ui-nav-item object-tool"
          aria-haspopup="dialog"
          aria-keyshortcuts={keys}
          tabIndex={i === current ? 0 : -1}
          onFocus={() => setActive(i)}
          onClick={onClick}
          onKeyDown={(e) => onKeyDown(e, i)}
        >
          <Icon size={20} aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );
}
