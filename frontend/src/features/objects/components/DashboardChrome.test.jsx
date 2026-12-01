import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DashboardModals from './DashboardModals';
import DashboardPagination from '../../../components/DashboardPagination';
import DashboardFilterPanel from '../../../components/DashboardFilterPanel';
import CommandBar from './Toolbar/CommandBar';

let root;
beforeEach(() => {
  root = document.createElement('div');
  root.id = 'root';
  document.body.appendChild(root);
});
afterEach(() => {
  cleanup();
  root.remove();
  vi.restoreAllMocks();
});

const noop = () => {};
function modalProps(over = {}) {
  return {
    showExportModal: false, setShowExportModal: vi.fn(), exportScope: 'selected', setExportScope: noop,
    exportFormat: 'md', setExportFormat: noop, exportTemplate: 'raw', setExportTemplate: noop,
    exporting: false, handleExportSelected: vi.fn(), selectedIds: new Set(['a', 'b']),
    bulkModal: null, setBulkModal: vi.fn(), bulkDomainId: '', setBulkDomainId: vi.fn(),
    bulkTagId: '', setBulkTagId: vi.fn(), bulkType: 'note', setBulkType: vi.fn(),
    bulkStatus: 'active', setBulkStatus: vi.fn(), bulkActionLoading: false,
    domains: [{ id: 'd1', name: 'Work' }], tags: [{ id: 't1', name: 'urgent' }],
    createDomainInline: noop, createTagInline: noop, bulkAddDomain: vi.fn(), bulkAddTag: vi.fn(),
    bulkRemoveDomain: vi.fn(), bulkRemoveTag: vi.fn(), bulkDelete: vi.fn(), bulkChangeType: vi.fn(),
    bulkSetStatus: vi.fn(),
    ...over,
  };
}

describe('DashboardModals', () => {
  it('opens export as a labelled dialog and closes on Escape', () => {
    const props = modalProps({ showExportModal: true });
    render(<DashboardModals {...props} />, { container: root });
    const dialog = screen.getByRole('dialog', { name: 'Export 2 selected' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByLabelText('Scope')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Format')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Template')).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(props.setShowExportModal).toHaveBeenCalledWith(false);
  });

  it.each([
    ['add_domain', 'Add domain to 2 objects'],
    ['add_tag', 'Add tag to 2 objects'],
    ['remove_domain', 'Remove domain from 2 objects'],
    ['remove_tag', 'Remove tag from 2 objects'],
    ['change_type', 'Change type for 2 objects'],
    ['set_status', 'Set status for 2 objects'],
    ['delete', 'Move 2 objects to Trash?'],
  ])('opens %s as a labelled dialog and closes on Escape', (bulkModal, name) => {
    const props = modalProps({ bulkModal });
    render(<DashboardModals {...props} />, { container: root });
    expect(screen.getByRole('dialog', { name })).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement, { key: 'Escape' });
    expect(props.setBulkModal).toHaveBeenCalledWith(null);
  });

  it('runs the bulk action from the confirm button', () => {
    const props = modalProps({ bulkModal: 'delete' });
    render(<DashboardModals {...props} />, { container: root });
    fireEvent.click(screen.getByRole('button', { name: 'Move to Trash' }));
    expect(props.bulkDelete).toHaveBeenCalledTimes(1);
  });

  it('keeps the action disabled until a domain is chosen', () => {
    render(<DashboardModals {...modalProps({ bulkModal: 'remove_domain' })} />, { container: root });
    expect(screen.getByRole('button', { name: 'Remove domain' })).toBeDisabled();
  });
});

describe('DashboardPagination', () => {
  const props = { page: 2, totalPages: 5, totalCount: 120, pageSize: 25, itemCount: 25, loading: false };

  it('marks the current page', () => {
    render(<DashboardPagination {...props} onPageChange={noop} />);
    const nav = screen.getByRole('navigation', { name: 'Objects pages' });
    expect(within(nav).getByRole('button', { name: 'Page 2' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('button', { name: 'Page 3' })).not.toHaveAttribute('aria-current');
  });

  it('keeps the summary and changes page', () => {
    const onPageChange = vi.fn();
    render(<DashboardPagination {...props} onPageChange={onPageChange} />);
    expect(screen.getByText('Showing 26–50 of 120 · Page 2 of 5')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Next/ }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});

describe('filters', () => {
  it('labels every filter control', () => {
    render(
      <DashboardFilterPanel
        typeFilter="" setTypeFilter={noop} statusFilter="" setStatusFilter={noop} domainFilter="" setDomainFilter={noop}
        tagFilter="" setTagFilter={noop} dateFrom="" setDateFrom={noop} dateTo="" setDateTo={noop} dueFrom="" setDueFrom={noop}
        dueTo="" setDueTo={noop} domains={[]} tags={[]} onCreateDomain={noop} onCreateTag={noop} onApply={noop} onClear={noop}
      />,
    );
    const group = screen.getByRole('group', { name: 'Filters' });
    for (const label of ['Type', 'Status', 'Updated from', 'Updated to', 'Due from', 'Due to']) {
      expect(within(group).getByLabelText(label)).toBeInTheDocument();
    }
  });
});

describe('CommandBar search', () => {
  it.each(['>x', '/x'])('focusing the search with "%s" keeps focus there (no palette, no keyboard trap)', (query) => {
    const onSearchSubmit = vi.fn((e) => e.preventDefault());
    render(
      <MemoryRouter>
        <CommandBar searchQuery={query} onSearchChange={noop} onSearchSubmit={onSearchSubmit} />
      </MemoryRouter>,
    );
    const input = screen.getByRole('searchbox', { name: 'Search knowledge objects' });
    input.focus();
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(input).toHaveAttribute('placeholder', 'Search knowledge objects…');
    fireEvent.submit(input.closest('form'));
    expect(onSearchSubmit).toHaveBeenCalledTimes(1);
  });
});
