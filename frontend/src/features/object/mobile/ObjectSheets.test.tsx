import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ObjectSheets from './ObjectSheets';

afterEach(cleanup);

function setup(panel: string | null, over: Partial<Parameters<typeof ObjectSheets>[0]> = {}) {
  const exportState = { format: 'md' as const, setFormat: vi.fn(), run: vi.fn(), setShow: vi.fn() };
  const props = {
    open: true,
    onClose: vi.fn(),
    links: (side: 'out' | 'in') => <p>{`links ${side}`}</p>,
    details: <p>Status</p>,
    history: <p>Versions body</p>,
    files: <p>Files body</p>,
    exportState,
    ai: <h2>Run a prompt</h2>,
    aiOpen: false,
    onCloseAi: vi.fn(),
    ...over,
  };
  render(
    <MemoryRouter initialEntries={[panel ? `/objects/o1?panel=${panel}` : '/objects/o1']}>
      <ObjectSheets {...props} />
    </MemoryRouter>,
  );
  return { ...props, exportState };
}

describe('ObjectSheets', () => {
  it('Connections: a medium sheet with "Links out | Backlinks"', () => {
    setup('connections');
    const sheet = screen.getByRole('dialog', { name: 'Connections' });
    expect(sheet).toHaveAttribute('data-detent', 'medium');
    const segments = within(sheet).getByRole('radiogroup', { name: 'Show' });
    expect(within(segments).getAllByRole('radio').map((r) => r.textContent)).toEqual(['Links out', 'Backlinks']);
    expect(within(sheet).getByText('links out')).toBeInTheDocument();
    fireEvent.click(within(segments).getByRole('radio', { name: 'Backlinks' }));
    expect(within(sheet).getByText('links in')).toBeInTheDocument();
    expect(within(sheet).queryByText('links out')).not.toBeInTheDocument();
  });

  it('no ?panel=: Connections', () => {
    setup(null);
    expect(screen.getByRole('dialog', { name: 'Connections' })).toBeInTheDocument();
  });

  it('Details, Version history and Files & export are large sheets', () => {
    for (const [panel, name, body] of [['properties', 'Details', 'Status'], ['history', 'Version history', 'Versions body'], ['files', 'Files & export', 'Files body']]) {
      setup(panel);
      const sheet = screen.getByRole('dialog', { name });
      expect(sheet).toHaveAttribute('data-detent', 'large');
      expect(within(sheet).getByText(body)).toBeInTheDocument();
      cleanup();
    }
  });

  it('Files & export exports in the chosen format, or opens the other options', () => {
    const { exportState } = setup('files');
    const sheet = screen.getByRole('dialog', { name: 'Files & export' });
    // The desktop Export menu's labels, from the same list.
    expect(within(sheet).getAllByRole('option').map((o) => o.textContent)).toEqual(['Markdown', 'HTML', 'PDF (print)', 'Word', 'JSON', 'Text']);
    fireEvent.change(within(sheet).getByRole('combobox', { name: 'Format' }), { target: { value: 'pdf' } });
    expect(exportState.setFormat).toHaveBeenCalledWith('pdf');
    fireEvent.click(within(sheet).getByRole('button', { name: 'Export as Markdown' }));
    expect(exportState.run).toHaveBeenCalledTimes(1);
    fireEvent.click(within(sheet).getByRole('button', { name: 'More export options…' }));
    expect(exportState.setShow).toHaveBeenCalledWith(true);
  });

  it('closed: no sheet; Close asks the page to close it', () => {
    const { onClose } = setup('history');
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Version history' })).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    cleanup();
    setup('history', { open: false });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('the AI sheet is large, with the panel’s own heading and Close only', () => {
    const onCloseAi = vi.fn();
    setup('history', { open: false, aiOpen: true, onCloseAi });
    const sheet = screen.getByRole('dialog', { name: 'AI' });
    expect(within(sheet).getByRole('heading', { name: 'Run a prompt' })).toBeInTheDocument();
    expect(sheet).toHaveAttribute('data-detent', 'large');
    expect(within(sheet).queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.keyDown(sheet, { key: 'Escape' });
    expect(onCloseAi).toHaveBeenCalledTimes(1);
  });
});
