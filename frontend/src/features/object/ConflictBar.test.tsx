import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ToastProvider } from '../../components/ui/Toaster';
import ConflictBar from './ConflictBar';
import { useDetailsDrawer } from './useDetailsDrawer';
import type { SaveQueue } from './save/saveQueue';

vi.mock('../../lib/reportError', () => ({ reportError: vi.fn() }));

const COPY = 'This object changed somewhere else. Nothing has been overwritten.';
const FOOTNOTE = 'Whichever you pick, the other stays in version history.';

function fakeQueue(over: Partial<SaveQueue> = {}) {
  return { keepMine: vi.fn(async () => {}), loadTheirs: vi.fn(async () => {}), ...over } as unknown as SaveQueue;
}

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

/** The bar as the object page wires it: "View their version" opens the History tab through useDetailsDrawer. */
function Bar({ queue, onLoaded }: { queue: SaveQueue; onLoaded?: () => void }) {
  const { openPanel } = useDetailsDrawer();
  return <ConflictBar queue={queue} onLoaded={onLoaded} onViewHistory={() => openPanel('history')} />;
}

const renderBar = (queue: SaveQueue, onLoaded = vi.fn()) =>
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/objects/o1?panel=files']}>
        <Bar queue={queue} onLoaded={onLoaded} />
        <Search />
      </MemoryRouter>
    </ToastProvider>,
  );

describe('ConflictBar', () => {
  it('is an alert with the board 16 copy, on the .conflict-bar root', () => {
    renderBar(fakeQueue());
    // (The Toaster's error region is the other alert on the page.)
    const bar = screen.getByText(COPY).closest('.conflict-bar');
    expect(bar).toHaveAttribute('role', 'alert');
    expect(bar).toHaveTextContent(COPY);
    expect(bar).toHaveTextContent(FOOTNOTE);
  });

  it('Keep mine and Take theirs call the queue; Take theirs confirms with a toast', async () => {
    const queue = fakeQueue();
    const onLoaded = vi.fn();
    renderBar(queue, onLoaded);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Keep mine' })); });
    expect(queue.keepMine).toHaveBeenCalledTimes(1);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Take theirs' })); });
    expect(queue.loadTheirs).toHaveBeenCalledTimes(1);
    expect(onLoaded).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Your version was saved to history')).toBeInTheDocument();
  });

  it('"View their version" switches the side panel to History', () => {
    renderBar(fakeQueue());
    fireEvent.click(screen.getByRole('button', { name: 'View their version' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?panel=history');
  });

  it('disables both buttons while one runs', async () => {
    let finish = () => {};
    const queue = fakeQueue({ keepMine: vi.fn(() => new Promise<void>((r) => { finish = r; })) });
    renderBar(queue);
    fireEvent.click(screen.getByRole('button', { name: 'Keep mine' }));
    expect(screen.getByRole('button', { name: 'Keep mine' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Take theirs' })).toBeDisabled();
    await act(async () => { finish(); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Take theirs' })).toBeEnabled());
  });

  it('a failure shows an error toast and keeps the bar', async () => {
    const queue = fakeQueue({ keepMine: vi.fn(async () => { throw { message: 'Failed to fetch' }; }) });
    renderBar(queue);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Keep mine' })); });
    expect(await screen.findByText(/reach the server/)).toBeInTheDocument();
    expect(screen.getByText(COPY)).toBeInTheDocument();
  });
});
