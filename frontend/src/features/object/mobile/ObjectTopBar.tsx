import type { ReactNode } from 'react';
import { Copy, Ellipsis, History as HistoryIcon, Paperclip, Pin, Trash2 } from 'lucide-react';
import IconButton from '../../../components/ui/IconButton';
import Menu, { type MenuItem } from '../../../components/ui/Menu';
import MobileHeader from '../../shell/MobileHeader';
import { useRouteMeta, type Crumb } from '../../shell/routeMeta';
import type { useObjectActions } from '../hooks/useObjectActions';
import type { PanelId } from '../SidePanel';
import type { ObjectRow } from '../types';

type Props = {
  object: ObjectRow;
  isOwner: boolean;
  actions: Pick<ReturnType<typeof useObjectActions>, 'togglePin' | 'pinning' | 'duplicate' | 'duplicating' | 'remove' | 'deleting'>;
  /** The save state (`SaveIndicator`), centred. */
  status: ReactNode;
  onOpenPanel: (panel: PanelId) => void;
  /** The object is still being created: Pin and More wait for it. */
  disabled?: boolean;
};

/**
 * The object page's top bar at ≤ 768 px (M04): "‹ <parent crumb>", the save state centred, then
 * Pin and More. More holds what the side panel's action row and ⋯ menu did: Version history,
 * Files & export, Duplicate and Move to Trash. Pin, Duplicate and Move to Trash are the owner's.
 */
export default function ObjectTopBar({ object, isOwner, actions, status, onOpenPanel, disabled = false }: Props) {
  const { togglePin, pinning, duplicate, duplicating, remove, deleting } = actions;
  const { crumbs } = useRouteMeta();
  const back = crumbs.slice(0, -1).reverse().find((c): c is Required<Crumb> => !!c.to);
  const items: MenuItem[] = [
    { id: 'history', label: 'Version history', icon: HistoryIcon, shortcut: ['H'], onSelect: () => onOpenPanel('history') },
    { id: 'files', label: 'Files & export', icon: Paperclip, shortcut: ['F'], onSelect: () => onOpenPanel('files') },
    ...(isOwner ? [
      { id: 'duplicate', label: duplicating ? 'Duplicating…' : 'Duplicate', icon: Copy, onSelect: () => { if (!duplicating) duplicate(); } },
      { id: 'trash', label: 'Move to Trash', icon: Trash2, danger: true, onSelect: () => { if (!deleting) remove(); } },
    ] : []),
  ];
  return (
    <MobileHeader
      back={back}
      centre={status}
      trailing={(
        <>
          {isOwner && (
            <IconButton
              label="Pin"
              icon={Pin}
              variant="secondary"
              className="object-pin"
              aria-pressed={!!object.is_pinned}
              onClick={togglePin}
              disabled={pinning || disabled}
            />
          )}
          <Menu
            trigger={(p) => <IconButton {...p} label="More actions" icon={Ellipsis} variant="secondary" disabled={disabled} />}
            items={items}
            align="end"
          />
        </>
      )}
    />
  );
}
