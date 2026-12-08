import type { ReactNode } from 'react';
import { Pin } from 'lucide-react';
import Button from '../../components/ui/Button';
import TypeMark from '../../components/TypeMark';
import { useSetCrumb } from '../shell/CrumbContext';
import type { useObjectActions } from './hooks/useObjectActions';
import type { ObjectRow } from './types';

type HeaderProps = {
  object: ObjectRow;
  /** The save state (`SaveIndicator`), top right. */
  status: ReactNode;
  /** Below 1280 px: the "Details" button that opens the side panel drawer. */
  details?: ReactNode;
};

/**
 * The top of the editor column (board 03): the type's mark and, on the right, the save state.
 * The title goes to the top bar's crumbs as well.
 */
export default function Header({ object, status, details }: HeaderProps) {
  useSetCrumb(object.title);
  return (
    <div className="object-header">
      <TypeMark type={object.type} size={40} />
      <div className="object-header-end">
        {status}
        {details}
      </div>
    </div>
  );
}

type ActionsProps = {
  object: ObjectRow;
  isOwner: boolean;
  canEdit: boolean;
  actions: ReturnType<typeof useObjectActions>;
  onToggleExport: () => void;
  onToggleShare: () => void;
};

/** The side panel's action row. Editing happens in place (no Edit/Save). */
export function HeaderActions({ object, isOwner, canEdit, actions, onToggleExport, onToggleShare }: ActionsProps) {
  const { togglePin, pinning, duplicate, duplicating, remove, deleting, saveVersion, savingVersion } = actions;
  return (
    <>
      {isOwner && (
        <Button onClick={togglePin} disabled={pinning} title={object.is_pinned ? 'Unpin from top' : 'Pin to top'}>
          <Pin size={16} aria-hidden="true" />
          {object.is_pinned ? 'Unpin' : 'Pin'}
        </Button>
      )}
      {isOwner && <Button onClick={onToggleShare}>Share</Button>}
      <Button onClick={onToggleExport}>Export</Button>
      {isOwner && (
        <Button onClick={duplicate} disabled={duplicating} title="Duplicate (copy domains and tags)">{duplicating ? 'Duplicating…' : 'Duplicate'}</Button>
      )}
      {canEdit && (
        <Button onClick={saveVersion} disabled={savingVersion} title="Keep the current text in version history">
          {savingVersion ? 'Saving version…' : 'Save version'}
        </Button>
      )}
      {isOwner && <Button variant="danger" onClick={remove} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete'}</Button>}
    </>
  );
}
