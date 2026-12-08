import type { ReactNode, Ref } from 'react';
import { Copy, Ellipsis, History as HistoryIcon, Paperclip, Pin, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import IconButton from '../../components/ui/IconButton';
import Menu, { type MenuItem } from '../../components/ui/Menu';
import { ariaKeyshortcuts } from '../../lib/keyboardMap';
import TypeMark from '../../components/TypeMark';
import { useSetCrumb } from '../shell/CrumbContext';
import type { useObjectActions } from './hooks/useObjectActions';
import type { ExportFormat } from './hooks/useObjectExport';
import type { PanelId } from './SidePanel';
import type { ObjectRow } from './types';

type HeaderProps = {
  object: ObjectRow;
  /** The save state (`SaveIndicator`), top right. None on phones: it is in the top bar there. */
  status?: ReactNode;
  /** Below 1280 px: the "Details" button that opens the side panel drawer. */
  details?: ReactNode;
  /** Phones (M04): "NOTE · ENGINEERING" beside a 32 px mark, in place of the save state. */
  eyebrow?: string;
};

/**
 * The top of the editor column (board 03): the type's mark and, on the right, the save state.
 * The title goes to the top bar's crumbs as well.
 */
export default function Header({ object, status, details, eyebrow }: HeaderProps) {
  useSetCrumb(object.title);
  return (
    <div className="object-header">
      <TypeMark type={object.type} size={eyebrow ? 32 : 40} />
      {eyebrow ? <p className="object-eyebrow">{eyebrow}</p> : (
        <div className="object-header-end">
          {status}
          {details}
        </div>
      )}
    </div>
  );
}

type ActionsProps = {
  object: ObjectRow;
  isOwner: boolean;
  actions: Pick<ReturnType<typeof useObjectActions>, 'togglePin' | 'pinning' | 'duplicate' | 'duplicating' | 'remove' | 'deleting'>;
  onShare: () => void;
  /** Opens the run-prompt panel (also Ctrl+Shift+R, handled by useRunPrompt). */
  onRunPrompt: () => void;
  /** "Run prompt" itself: the AI panel gives focus back to it when it closes. */
  runPromptRef?: Ref<HTMLButtonElement>;
  /** Exports at once in this format, with the current include choices. */
  onExport: (format: ExportFormat) => void;
  /** "More export options…": the format, template and include choices. */
  onMoreExport: () => void;
  onOpenPanel: (panel: PanelId) => void;
};

const EXPORT_FORMATS: Array<[ExportFormat, string]> = [
  ['md', 'Markdown'], ['html', 'HTML'], ['pdf', 'PDF (print)'], ['docx', 'Word'], ['json', 'JSON'], ['txt', 'Text'],
];
const RUN_PROMPT_KEYS = ['mod', 'shift', 'R'];

/**
 * The side panel's action row (boards 03, 18): Pin, Share, Run prompt, the Export menu and the ⋯
 * menu. Pin, Share, Run prompt, Duplicate and Move to Trash are the owner's.
 */
export function HeaderActions({ object, isOwner, actions, onShare, onRunPrompt, runPromptRef, onExport, onMoreExport, onOpenPanel }: ActionsProps) {
  const { togglePin, pinning, duplicate, duplicating, remove, deleting } = actions;
  const exportItems: MenuItem[] = [
    ...EXPORT_FORMATS.map(([format, label]) => ({ id: format, label, onSelect: () => onExport(format) })),
    { id: 'more', label: 'More export options…', icon: SlidersHorizontal, onSelect: onMoreExport },
  ];
  const moreItems: (MenuItem | 'separator')[] = [
    ...(isOwner ? [{ id: 'duplicate', label: duplicating ? 'Duplicating…' : 'Duplicate', icon: Copy, onSelect: () => { if (!duplicating) duplicate(); } }] : []),
    { id: 'history', label: 'Version history', icon: HistoryIcon, shortcut: ['H'], onSelect: () => onOpenPanel('history') },
    { id: 'files', label: 'Files', icon: Paperclip, shortcut: ['F'], onSelect: () => onOpenPanel('files') },
    ...(isOwner ? [{ id: 'trash', label: 'Move to Trash', icon: Trash2, danger: true, onSelect: () => { if (!deleting) remove(); } }] : []),
  ];
  return (
    <>
      {isOwner && (
        <IconButton
          label="Pin"
          icon={Pin}
          iconSize={16}
          variant="secondary"
          className="object-pin"
          aria-pressed={!!object.is_pinned}
          onClick={togglePin}
          disabled={pinning}
        />
      )}
      {isOwner && <Button onClick={onShare}>Share</Button>}
      {isOwner && (
        <Button ref={runPromptRef} variant="primary" onClick={onRunPrompt} aria-keyshortcuts={ariaKeyshortcuts(RUN_PROMPT_KEYS)}>
          <Sparkles size={16} aria-hidden="true" />
          Run prompt
        </Button>
      )}
      <Menu trigger={(p) => <Button {...p}>Export</Button>} items={exportItems} align="end" />
      <Menu trigger={(p) => <IconButton {...p} label="More actions" icon={Ellipsis} iconSize={16} variant="secondary" />} items={moreItems} align="end" />
    </>
  );
}
