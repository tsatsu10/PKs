import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { stubVisualViewport } from '../../../test/visualViewport';
import ObjectToolbar from './ObjectToolbar';

let viewport: ReturnType<typeof stubVisualViewport> | null = null;
afterEach(() => {
  cleanup();
  viewport?.restore();
  viewport = null;
});

const handlers = () => ({ onLinks: vi.fn(), onAi: vi.fn(), onShare: vi.fn(), onDetails: vi.fn() });

describe('ObjectToolbar', () => {
  it('a toolbar of Links <n>, AI, Share, Details, each opening its sheet', () => {
    const h = handlers();
    render(<ObjectToolbar linkCount={2} {...h} />);
    const toolbar = screen.getByRole('toolbar', { name: 'Object' });
    const buttons = Array.from(toolbar.querySelectorAll('button'));
    expect(buttons.map((b) => b.textContent)).toEqual(['Links 2', 'AI', 'Share', 'Details']);
    for (const b of buttons) expect(b).toHaveAttribute('aria-haspopup', 'dialog');
    fireEvent.click(screen.getByRole('button', { name: 'Links 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'AI' }));
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    for (const fn of Object.values(h)) expect(fn).toHaveBeenCalledTimes(1);
  });

  it('marks <html> while shown (the page keeps room for it), not while the keyboard hides it', () => {
    const html = document.documentElement;
    viewport = stubVisualViewport(812, 812);
    const { unmount } = render(<ObjectToolbar linkCount={0} {...handlers()} />);
    expect(html).toHaveClass('pks-object-toolbar');
    act(() => viewport!.resize(400));
    expect(html).not.toHaveClass('pks-object-toolbar');
    act(() => viewport!.resize(812));
    expect(html).toHaveClass('pks-object-toolbar');
    unmount();
    expect(html).not.toHaveClass('pks-object-toolbar');
  });

  it('AI names its shortcut, Ctrl+Shift+R, as Run prompt does on desktop', () => {
    render(<ObjectToolbar linkCount={0} {...handlers()} />);
    expect(screen.getByRole('button', { name: 'AI' })).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/^(Control|Meta)\+Shift\+R$/));
    expect(screen.getByRole('button', { name: 'Details' })).not.toHaveAttribute('aria-keyshortcuts');
  });

  it('leaves out AI and Share when they are not given (not the owner)', () => {
    render(<ObjectToolbar linkCount={0} onLinks={vi.fn()} onDetails={vi.fn()} />);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Links 0', 'Details']);
  });

  it('is one tab stop; arrow keys, Home and End move between the tools', () => {
    render(<ObjectToolbar linkCount={1} {...handlers()} />);
    const [links, ai, , details] = screen.getAllByRole('button');
    expect(screen.getAllByRole('button').map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
    links.focus();
    fireEvent.keyDown(links, { key: 'ArrowRight' });
    expect(ai).toHaveFocus();
    expect(ai.tabIndex).toBe(0);
    expect(links.tabIndex).toBe(-1);
    fireEvent.keyDown(ai, { key: 'End' });
    expect(details).toHaveFocus();
    fireEvent.keyDown(details, { key: 'ArrowRight' });
    expect(links).toHaveFocus();
    fireEvent.keyDown(links, { key: 'ArrowLeft' });
    expect(details).toHaveFocus();
    fireEvent.keyDown(details, { key: 'Home' });
    expect(links).toHaveFocus();
  });

  it('is hidden while the on-screen keyboard is open', () => {
    viewport = stubVisualViewport(812, 812);
    render(<ObjectToolbar linkCount={2} {...handlers()} />);
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
    act(() => viewport!.resize(400));
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
    act(() => viewport!.resize(812));
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
  });

  it('stays while one of its sheets is open, even with the keyboard up (it takes focus back on close)', () => {
    viewport = stubVisualViewport(812, 812);
    const { rerender } = render(<ObjectToolbar linkCount={2} {...handlers()} held />);
    act(() => viewport!.resize(400));
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
    rerender(<ObjectToolbar linkCount={2} {...handlers()} held={false} />);
    expect(screen.getByRole('toolbar')).toBeInTheDocument();
  });
});
