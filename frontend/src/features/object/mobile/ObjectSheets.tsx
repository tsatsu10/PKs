import { useState, type ReactNode, type RefObject } from 'react';
import { useSearchParams } from 'react-router-dom';
import Button from '../../../components/ui/Button';
import Field from '../../../components/ui/Field';
import SegmentedControl from '../../../components/ui/SegmentedControl';
import Select from '../../../components/ui/Select';
import Sheet from '../../../components/ui/Sheet';
import { PANELS, PanelSection, type PanelId } from '../SidePanel';
import type { LinkSide } from '../Links';
import type { ExportFormat, useObjectExport } from '../hooks/useObjectExport';

const FORMATS: Record<ExportFormat, string> = { md: 'Markdown', html: 'HTML', pdf: 'PDF', docx: 'Word', json: 'JSON', txt: 'Text' };
const SIDES = [{ value: 'out', label: 'Links out' }, { value: 'in', label: 'Backlinks' }];
const TITLES: Record<PanelId, string> = { connections: 'Connections', properties: 'Details', files: 'Files & export', history: 'Version history' };

type ExportState = Pick<ReturnType<typeof useObjectExport>, 'format' | 'setFormat' | 'run' | 'setShow'>;

type Props = {
  /** The sheet for `?panel=` is open (useDetailsDrawer's `open`). */
  open: boolean;
  onClose: () => void;
  /** The Connections tab's body, for one side. */
  links: (side: LinkSide) => ReactNode;
  /** The Properties, History and Files tabs' bodies. */
  details: ReactNode;
  history: ReactNode;
  files: ReactNode;
  exportState: ExportState;
  /** The AI mode ("Run a prompt", with its own heading and Close). */
  ai: ReactNode;
  aiOpen: boolean;
  onCloseAi: () => void;
  aiHeadingRef?: RefObject<HTMLHeadingElement | null>;
};

/** "Export this object" under the files (M24): a format, then export; the template and sections behind "More export options…". */
function ExportSection({ exportState }: { exportState: ExportState }) {
  const { format, setFormat, run, setShow } = exportState;
  return (
    <PanelSection title="Export this object">
      <Field label="Format">
        {(f) => (
          <Select id={f.id} value={format} onChange={(e) => setFormat(e.target.value as ExportFormat)}>
            {Object.entries(FORMATS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        )}
      </Field>
      {/* History's button row: the same wrap and spacing. */}
      <div className="object-version-actions">
        <Button variant="primary" onClick={() => { void run(); }}>{`Export as ${FORMATS[format]}`}</Button>
        <Button variant="ghost" onClick={() => setShow(true)}>More export options…</Button>
      </div>
    </PanelSection>
  );
}

/**
 * The side panel's tabs as bottom sheets at ≤ 768 px (M05, M19, M20, M24), one at a time, chosen
 * by `?panel=` as the tabs are: Connections (medium) with "Links out | Backlinks", Details,
 * Version history, and Files & export. The AI mode is its own large sheet (M21).
 */
export default function ObjectSheets({ open, onClose, links, details, history, files, exportState, ai, aiOpen, onCloseAi, aiHeadingRef }: Props) {
  const [params] = useSearchParams();
  const asked = params.get('panel');
  const panel: PanelId = PANELS.find((p) => p.id === asked)?.id ?? 'connections';
  const [side, setSide] = useState<LinkSide>('out');
  const bodies: Record<PanelId, ReactNode> = {
    connections: (
      <>
        <SegmentedControl label="Show" value={side} onChange={(v) => setSide(v as LinkSide)} options={SIDES} />
        {links(side)}
      </>
    ),
    properties: details,
    history,
    files: (
      <>
        {files}
        <ExportSection exportState={exportState} />
      </>
    ),
  };
  return (
    <>
      <Sheet
        key={panel}
        open={open}
        onClose={onClose}
        title={TITLES[panel]}
        detent={panel === 'connections' ? 'medium' : 'large'}
        className="object-sheet"
      >
        {bodies[panel]}
      </Sheet>
      {/* The panel has its own "Run a prompt" heading and Close, so the sheet shows no header. */}
      <Sheet open={aiOpen} onClose={onCloseAi} title="AI" titleHidden detent="large" initialFocusRef={aiHeadingRef}>
        {ai}
      </Sheet>
    </>
  );
}
