import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { axeViolations } from '../../../test/axe';
import { stubMatchMedia } from '../../../test/matchMedia';

vi.mock('../hooks/useRowVisibility', () => ({ useRowVisibility: () => undefined }));
vi.mock('../../../data/usePrefetchObject', () => ({ usePrefetchObject: () => () => ({}) }));
vi.mock('./Views/LinkedBar', () => ({ default: () => null }));

import CommandBar from './Toolbar/CommandBar';
import Trailhead from './Hero/Trailhead';
import TimelineRow from './Views/TimelineRow';

const noop = () => {};
const obj = { id: 'o1', title: 'Axe smoke target', type: 'note', updated_at: new Date().toISOString(), current_version: 1, summary: 'A long snippet' };

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

// The e2e axe pass on `/` runs strict (A11Y_STRICT=1): a visible text that the accessible name
// doesn't contain is a serious violation (WCAG 2.5.3).
describe('dashboard names contain their visible text (label-content-name-mismatch)', () => {
  it('command bar, trailhead and stream row', async () => {
    stubMatchMedia(() => false);
    const { container } = render(
      <MemoryRouter>
        <CommandBar searchQuery="" onSearchChange={noop} onSearchSubmit={noop} viewMode="stream" onViewModeChange={noop} onOpenFilters={noop} onOpenCommandPalette={noop} onToggleQuickAdd={noop} showFilters={false} />
        <Trailhead kind="resume" object={obj} shortcutDigit="1" to="/objects/o1" />
        <TimelineRow obj={obj} to="/objects/o1" selected={false} onToggleSelect={noop} selectionMode={false} objectIndex={0} />
      </MemoryRouter>,
    );
    expect(await axeViolations(container, ['label-content-name-mismatch'])).toEqual([]);

    expect(screen.getByRole('button', { name: 'Command palette' })).toHaveAttribute('aria-keyshortcuts', expect.stringMatching(/^(Control|Meta)\+K$/));
    const trail = screen.getByRole('link', { name: /^Resume.*Axe smoke target/ });
    expect(trail).toHaveAttribute('aria-keyshortcuts', 'Alt+1');
    // The stream row's name stays short: type and title, not the snippet. (jsdom loads no CSS, so
    // inline parts join without spaces; in the browser the flex items are spaced.)
    const row = container.querySelector('a.timeline-row');
    expect(row).toHaveAccessibleName(expect.stringMatching(/^note ?Axe smoke target/i));
    expect(row).not.toHaveAccessibleName(expect.stringMatching(/snippet/));
  });
});
