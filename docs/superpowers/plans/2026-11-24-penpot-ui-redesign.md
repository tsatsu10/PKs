# Penpot UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the PKS frontend's shell, components and every screen backed by an existing feature so they match the Penpot design (`design/pks`), at 1440 px and 375 px, in dark and light themes.

**Architecture:** The design's colour tokens already match the app's tokens: `frontend/design-tokens/tokens.json` is the Penpot export, and only one font fallback differs. So the work is layout, components and navigation. The order is:
1. Foundation: reference images, the screenshot harness, tokens and primitives.
2. The shell, which lives in `src/features/shell/`.
3. Screens, grouped by area.
4. The mobile shell and sheets.
5. A close-out.

Each milestone is one PR from `main`. Design screens for features that don't exist yet are in Appendix A and are not built here.

**Tech Stack:** React 19, Vite, React Router 7 (declarative `<BrowserRouter><Routes>`, not a data router), TanStack Query 5, Supabase JS, BlockNote 0.55 (Mantine only inside the editor), lucide-react, Vitest + Testing Library (jsdom), Playwright + axe (CI only), stylelint, ESLint jsx-a11y.

**Spec:**
- `docs/design/penpot/desktop-inventory.md`: shell, 50 components and 44 desktop screens, with measurements and annotation rules.
- `docs/design/penpot/mobile-inventory.md`: the mobile shell, sheets and M01–M48.
- `design/pks/`: the Penpot 2.19 export (git-ignored). Each board has a PNG; Task 1 exports them to `design/reference/`.
- `docs/design/2026-10-13-ui-ux-design-requirements.md`: the product brief the design answers.

**Revision 2 (2026-11-24):** this revision folds in an independent review against the code. It covers 5 blockers, 16 major and 13 minor findings. Every "reuse X" claim below has been checked, with a file:line where it matters.

## Global Constraints

- **Scope:** UI only. Nothing under `supabase/` changes: no migrations, RPCs or edge functions. New **read** hooks over tables the client can already read are allowed, and they live in `src/data/` (the eslint `no-restricted-syntax` rule requires this). A design element that needs data the client can't read is left out (see "Left out" in each task) or listed in Appendix A.
- **Prerequisite:** Phase 0b part 3 (`phase-0b-part3-migration`) gets its browser pass, is merged with green CI, and only then does M1 branch from `main`.
- **Colour:** colour comes only from `var(--pks-*)`. `frontend/design-tokens/tokens.json` stays identical to the Penpot export, apart from the existing font fallback. New non-colour tokens are `--pks-*` names in `frontend/src/styles/derived.css`.
- **Motion:** `src/test/uiCss.test.ts:30` allows only `--pks-*` and `--mobile-nav-offset` in `components/ui/*.css`. New motion tokens are therefore `--pks-motion-*`.
  - `index.css`'s existing `--dur-fast: 160ms` and its reduced-motion block (`src/index.css:11-14,224-227`) are left alone.
  - New motion must stay ≤ 100 ms, except sheets at 200 ms, and must be 0 under `prefers-reduced-motion: reduce`.
- **Icons:** `lucide-react` only. The design's Unicode glyphs stand in for Lucide icons.
- **Fonts:** Plus Jakarta Sans, already self-hosted. Add no font packages. Monospace uses `--pks-font-mono`'s fallback stack.
- **Breakpoints:** mobile is `max-width: 768px`, desktop `min-width: 769px` (`src/breakpoints.js`). Write literal px in `@media` (`designTokens.test.js:132` forbids `var()` there).
- **Import boundary:** `src/components/**` must not import `src/features/**` (`eslint.config.js:60-69`). Shell code goes in `src/features/shell/`, capture in `src/features/capture/`. Only `src/routeConfig.jsx` and other features import them.
- **Routing:** the app uses `<BrowserRouter>` (`App.jsx:2,20-34`), so `useMatches` and route `handle` are not available. Per-route metadata (crumb, mobile chrome) comes from one `matchPath` table in `src/features/shell/routeMeta.ts`.
- **Accessibility:** WCAG 2.2 AA in both themes.
  - axe reports 0 serious or critical issues, enforced by `A11Y_STRICT=1` in CI (Task 1).
  - `eslint.a11y-baseline.js` may only shrink.
  - Focus is always visible.
  - Touch targets are ≥ 44 px at ≤ 768 px.
- **CSS budget** (revised; owner to confirm, see the handoff note):
  - `npm run check:css` passes at every commit.
  - **Primitive and shell tasks** (1–8, 19) may raise `css-budget.json` `maxBytes` by at most their stated allowance.
  - **Screen milestones** (M3, M4, M5) net out: the last task of the milestone ends with `maxBytes` ≤ the value at the milestone's start. A task inside the milestone may raise it temporarily, by at most 6 KB above that start.
  - Deletions come first inside each milestone. This replaces the per-screen-task rule, which the review showed can't be met: Home and the Settings layout need new CSS before the old CSS they replace can go.
  - If a milestone can't net out, stop and report the numbers.
- **Design rulings** (inconsistencies from desktop-inventory §0):
  - When a screen and the component library disagree, the screen wins.
  - The top-bar breadcrumb separator is " / ".
  - The palette is 640 px wide.
  - Filter rows use Chip 27 px.
  - Table rows are 44 px with sentence-case 12/700 headers.
  - ConfirmDialog is 480 px.
  - Toasts are centred on the main content area.
  - App inputs are 44 px; auth inputs are 48 px.
- **Copy:** board 38's copy is final. The Phase 0b glossary wins where they conflict: "Delete forever", not "Delete for good". "Save to Inbox" becomes "Save".
- **No silent feature loss:** every current route, action, shortcut and setting stays reachable unless it appears in a task's **Removed on purpose** list. A PR must copy that list into its description.
- **Shortcuts kept** (`AppLayout.jsx:50-85`, `lib/keyboardMap.js`, `useRunPrompt.ts:69`):
  - Ctrl+K palette, Ctrl+N new object, Ctrl+Shift+Q capture, Ctrl+Shift+S search page, Ctrl+Shift+R run prompt, `?` shortcuts.
  - j/k and the list keys on All objects.
  - Ctrl+K, Ctrl+N and Ctrl+Shift+Q work while typing. `?` does not (`isTypingTarget`).
- **Process:**
  - One PR per milestone. Wait for CI to finish green before merging: there is no branch protection, and `gh pr merge` doesn't wait.
  - Run local Vitest with `npx vitest run --maxWorkers=4`.
  - Write files containing backslashes with Write or Edit, not bash heredocs.
  - If a file listed in `eslint.a11y-baseline.js` is renamed or deleted, update the list in the same commit, because `lintRules.test.ts` reads each listed file.
- **Visual check (each screen task):**
  - Compare to the reference PNGs at 1440 and 375 px in both themes, using the CI `screens` artifact or a local `npm run dev` pass.
  - Accepted differences go in the PR description.

## Review Focus

1. **Old URLs and bookmarks.**
   - These must still land on the right screen with the query kept: `/integrations`, `/audit-logs`, `/import`, `/paste`, `/journal`, `/quick`, and `/` with any of `q, due, type, status, updated` (`useDashboardPage.js:88,238-241`).
   - So must `/objects/:id?runPrompt=<id>`.
   - Tests: Task 6, Task 9, Task 10.
2. **Long or missing content.**
   - Cases: 200-character titles, 15 tags, no display name, a deep crumb, zero objects.
   - Expected: titles ellipsize with the full text in `title`; chips wrap on desktop and scroll sideways on mobile; no horizontal page scroll.
   - Tests: Task 6, Task 10, Task 12.
3. **Offline with a persisted cache.**
   - Home, the palette and the object page render from IndexedDB, say they're offline, and show no error for cached data.
   - Tests: Task 7, Task 10.
4. **Shortcuts while typing and focus return.**
   - Ctrl+K, Ctrl+N and Ctrl+Shift+Q fire inside BlockNote and text fields. `?` doesn't.
   - Focus returns to the trigger when any popover, menu, dialog or sheet closes.
   - Tests: Task 4 (Menu), Task 5 (Sheet), Task 7, Task 8.
5. **Mobile fixed chrome.**
   - The tab bar, capture bar and object toolbar never cover the last list row, a focused input or the keyboard.
   - They respect `env(safe-area-inset-bottom)`.
   - Tests: Task 19, Task 20.

---

## Screen map: what this plan builds

| Design board(s) | Route | Task | Backed by |
|---|---|---|---|
| App shell (02, App frame, Nav item) | all protected routes | 6 | `AppLayout` → `features/shell` |
| 05, 05b Command palette | global | 7 | `CommandPalette`, `useSearchResults` |
| 06 Quick capture | global, `/quick` | 8 | `QuickCapture.jsx` logic |
| 36 Notifications | bell popover, `/notifications` | 8 | `data/notifications.ts` |
| 39 Shortcuts; 38 App states | global | 8 | `keyboardMap.js`, ErrorBoundary, banners |
| 21, 42 Saved view (table, gallery) layout | `/objects` "All objects" | 9 | the current dashboard list |
| 02, 11 Home, first run | `/` | 10 | trailheads, journal, `get_dashboard_activity`, new `useDueSoon` |
| 12 Search | `/search` | 11 | `search_knowledge_objects_with_snippets` |
| 03, 17, 18, 13 Object page | `/objects/:id` | 12, 13 | `features/object/*` |
| 14 AI panel, 15 Share, 16 Conflict; New object | `/objects/:id`, `/objects/new` | 14 | AiPanel, SharePanel, ConflictBar, ObjectNew |
| 04, 29, 30 + settings shell | `/settings/*` | 15, 16 | `Settings.jsx` sections |
| 32, 33, 34 | `/settings/data/import`, `/settings/integrations`, `/settings/activity` | 6 (routes), 15 (move), 17 (restyle) | Import, Integrations, AuditLogs |
| 19 Today, 20 Snippets, 27 Prompts, 28 Trash, (24 layout) Templates | `/today`, `/snippets`, `/prompts`, `/trash`, `/templates` | 18 | Journal, PasteBin, PromptBank, Trash, Templates |
| 01, 09, 10 Auth | public | 18 | fit check only (PR #21) |
| Mobile shell, M02, M11, M15–M18 | ≤ 768 px | 19 | as above |
| M04, M05, M19–M24 | `/objects/:id` ≤ 768 px | 20 | as above |
| Other M-boards for existing features, M48 (mapped to All objects) | ≤ 768 px | 21 | as above |

**Mobile tabs (decision):** Home · Objects · Today · Alerts.
- Inbox and Ask don't exist yet.
- Alerts gives Notifications an entry point. This **deliberately differs** from mobile-inventory §1.3, which hides chrome on Notifications: here the Notifications page is a tab root.
- Nav config marks tabs with `mobileTab`, so later phases can swap Inbox and Ask in.

---

## M0: prerequisite

### Task 0: Finish and merge Phase 0b part 3

- [ ] **Step 1:** Do the part 3 browser pass: 375 px and 1440 px, both themes, on the dashboard, object page, new object, Templates and Settings. Fix and commit anything broken.
- [ ] **Step 2:** Run `cd frontend && npm run lint && npm run lint:css && npm run typecheck && npx vitest run --maxWorkers=4 && npm run build && npm run check:bundle && npm run check:css`. Expected: all exit 0.
- [ ] **Step 3:** Push, open the PR, run `gh pr checks --watch` until every check is green, then merge.
- [ ] **Step 4:** `git switch main && git pull && git switch -c redesign/m1-foundation`

---

## M1: foundation (PR "redesign M1")

### Task 1: Design references, screenshot harness, e2e project wiring

**Files:**
- Create `frontend/scripts/export-design-refs.mjs`, `frontend/src/test/exportDesignRefs.test.js`, `frontend/e2e/screens.e2e.ts` and `frontend/e2e/screens.setup.ts`.
- Modify `frontend/e2e/support.ts`, `frontend/playwright.config.ts`, `frontend/package.json` and `.github/workflows/ci.yml`.
- Modify `.gitignore` (line 41) and `frontend/src/test/lintRules.test.ts`.

**Interfaces:**
- `slugBoard(name: string): string`, exported from the script: lowercase, every run of characters outside `[a-z0-9]` becomes one `-`, then trim dashes.
- CLI: `export-design-refs.mjs <exportDir> <outDir>` writes `<outDir>/<pageSlug>/<boardSlug>.png` plus `<outDir>/index.md`. Page slugs are `desktop-dark`, `desktop-light`, `mobile` and `components`.
  - Keep a frame only when `pages/<pageId>/<frameId>.json` has `parentId` `00000000-0000-0000-0000-000000000000`.
  - The image is `objects/<mediaId>.png`, where `mediaId` comes from `thumbnails/frame/<pageId>/<frameId>.json`.
  - Run the CLI only when the module is the entry point.
- `npm run design:refs` runs `node scripts/export-design-refs.mjs ../design/pks ../design/reference`.
- `support.ts`: `createObject(title, content?, opts?: { type?: string; is_pinned?: boolean; due_at?: string; userId?: string })`. Existing callers are unchanged.
  - New `createUser(email, password): Promise<string>`, using the admin client the same way `auth.setup.ts` does.
- Playwright projects. There is a global `testMatch: /.*\.e2e\.ts$/` (`playwright.config.ts:15`), so every project sets its own:
  - `chromium`: add `testIgnore: [/screens\.e2e\.ts/]`.
  - `a11y-mobile`: `testMatch: /a11y\.e2e\.ts/`, viewport 375×812, `isMobile: true`, `hasTouch: true`, dependency `setup`.
  - `screens-setup`: `testMatch: /screens\.setup\.ts/`. It creates two dedicated users, `screens-seeded@test.local` (12 mixed objects: 2 pinned, 2 due today, 1 overdue, a 200-character title) and `screens-fresh@test.local` (none). Their storage states go to `e2e/.auth/screens-seeded.json` and `e2e/.auth/screens-fresh.json`. Dedicated users keep other tests' objects out of the screenshots.
  - `screens`: `testMatch: /screens\.e2e\.ts/`, dependency `screens-setup`. It loops over `SCREENS: { name: string; path: string; user: 'seeded'|'fresh' }[]`, the viewports desktop 1440×900 and mobile 375×812 touch, and themes dark and light. It sets `localStorage['pks-theme']` before navigating and saves `test-results/screens/<viewport>-<theme>-<name>.png`. Nothing is asserted on pixels.
  - Initial `SCREENS`: `/`, `/objects/<seeded>`, `/search?q=ranking`, `/settings`, `/trash`.
- `package.json`: `"test:e2e": "playwright test --project=chromium --project=a11y-mobile"`, `"screens": "playwright test --project=screens"`, and `design:refs`.
- `ci.yml`, e2e job:
  - Set the env `A11Y_STRICT: '1'` (`a11y.e2e.ts:15`).
  - After `test:e2e`, run `npm run screens` and upload `frontend/test-results/screens` with `if: always()` as the artifact `screens`. This must run **before** the stress step, because Playwright clears `outputDir` on each run.
  - Change the stress step to `npx playwright test autosave-close --project=chromium --repeat-each=5`.
- `.gitignore` line 41: `design/` becomes `/design/`, because the unanchored rule also ignores `docs/design/`. Commit `docs/design/penpot/`.
- `lintRules.test.ts`: add `expect(a11yBaseline.length).toBeLessThanOrEqual(5)`, as a ratchet guard. Task 21 tightens it to `toEqual([])`.

- [ ] **Step 1: Write the failing test** `exportDesignRefs.test.js`:

```js
import { slugBoard } from '../../scripts/export-design-refs.mjs';
test('slugBoard', () => {
  expect(slugBoard('02 · Home')).toBe('02-home');
  expect(slugBoard('L05b · Command palette — empty, no results, offline (light)')).toBe('l05b-command-palette-empty-no-results-offline-light');
  expect(slugBoard('Mobile / Tab bar')).toBe('mobile-tab-bar');
  expect(slugBoard('Settings: AI')).toBe('settings-ai');
});
```

- [ ] **Step 2:** Run `npx vitest run src/test/exportDesignRefs.test.js`. Expected: FAIL (module not found).
- [ ] **Step 3:** Implement the script.
- [ ] **Step 4:** Run the test. Expected: PASS. Run `npm run design:refs`. Expected: `index.md` lists 217 boards.
- [ ] **Step 5:** Implement the `support.ts` additions, `screens.setup.ts`, `screens.e2e.ts`, the config, scripts, CI, `.gitignore` and the lint guard. Run `npx playwright test --list`. Expected: `smoke` appears only under `chromium`, `screens` only under `screens`, and `a11y` under both `chromium` and `a11y-mobile`. (Listing needs no stack.)
- [ ] **Step 6:** Commit: `test(e2e): design reference export, screenshot harness, per-project test wiring`.

### Task 2: Layout, elevation and motion tokens; nav icons

**CSS allowance:** +1.5 KB.

**Files:**
- Modify `frontend/src/styles/derived.css` and `frontend/src/test/designTokens.test.js`.
- Create `frontend/src/constants/icons.ts`.

**Interfaces:**
- `derived.css`, both themes:
  - Layout: `--pks-layout-sidebar: 248px`, `-topbar: 64px`, `-content-max: 1128px`, `-gutter: 32px`, `-measure: 680px`, `-object-panel: 400px`, `-settings-nav: 220px`, `-mobile-gutter: 16px`, `-mobile-text-gutter: 20px`.
  - Shadows: `--pks-shadow-float` (`0 10px 28px`, black 50% dark / slate-900 12% light) and `--pks-shadow-popover` (`0 8px 24px`, 45% / 12%). Build them with `color-mix` from `--pks-color-black` and `--pks-color-slate-900`.
  - Scrim: `--pks-scrim` becomes black 50% (dark) and slate-900 35% (light).
  - Motion:
    - `--pks-motion-fast: 90ms`
    - `--pks-motion-sheet: 200ms`
    - `--pks-motion-ease: cubic-bezier(0.2, 0, 0, 1)`
    - Both durations are `0ms` under `prefers-reduced-motion: reduce`.
- `icons.ts` exports `NAV_ICONS: Record<NavIconKey, LucideIcon>` for these keys and icons:

  | Key | Lucide icon |
  |---|---|
  | home | House |
  | search | Search |
  | objects | FileText |
  | today | CalendarDays |
  | capture | Plus |
  | prompts | Sparkles |
  | snippets | Code |
  | templates | LayoutTemplate |
  | domainsTags | Hash |
  | trash | Trash2 |
  | settings | Settings |
  | notifications | Bell |
  | help | Info |
  | profile | User |
  | appearance | SunMoon |
  | ai | Sparkles |
  | integrations | Link |
  | activity | Archive |
  | data | ArrowDownUp |
  | import | ArrowDownUp |
  | signOut | LogOut |
  | newObject | FilePlus |

- [ ] **Step 1: Write the failing tests** in `designTokens.test.js`:
  - `layout tokens defined`: each of the 9 layout names matches `/--pks-layout-[a-z-]+:\s*\d+px/` in derived.css.
  - `reduced motion zeroes pks motion`: a `prefers-reduced-motion: reduce` block sets `--pks-motion-fast: 0ms` and `--pks-motion-sheet: 0ms`.
  - `scrim per theme`: `--pks-scrim` is declared under both theme selectors.
- [ ] **Step 2:** Run them. Expected: 3 FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the tests, `npm run lint:css` and `npm run check:css`. Expected: PASS. Set `maxBytes` to the measured total.
- [ ] **Step 5:** Commit: `feat(tokens): layout, elevation and motion tokens; nav icon map`.

### Task 3: Restyle the primitives that exist

**CSS allowance:** +2 KB.

**Files:**
- `frontend/src/components/ui/`: Button, IconButton, Chip, Badge, Kbd, Input (Input and Textarea), Select, Card, Tabs, Dialog, ConfirmDialog, Popover, Pagination, EmptyState, Spinner, Toaster.
- `src/components/`: `Skeleton.jsx`, `Breadcrumbs.jsx`, `QueryError.tsx`, `TypeMark.jsx/.css`, `constants/typeMarks.js`.
- Their tests.

**Interfaces** (visual specs are in desktop-inventory §2):
- `Button`: add `size: 'lg'` (48 px, 16/600). Primary uses the gradient with on-accent text. Add `shortcut?: string[]`, rendered as Kbd inside the label.
- `Chip`: add `tone: 'selected' | 'outline' | 'ai'`, plus `onClick?` and `pressed?` (it renders as a `<button aria-pressed>` when `onClick` is set; it has no click API today, `Chip.tsx:5-17`). Height 27 px.
- `Badge`: add `tone: 'soon'`.
- `Kbd`: add `variant: 'square'` (22 px).
- `Input`: add `inputSize?: 'md' | 'lg'` (lg is 48 px, for auth). The name avoids the native `size` attribute (`Input.tsx:4`). The focus ring is a 2 px accent outline.
- `Textarea`: add `maxLength` + `showCount`. Show "0 / 500" while under the limit, and "Too long: 512 of 500 characters." with `role="alert"` when over.
- `Dialog`: add `size: 'capture' | 'palette' | 'wide'` (600, 640, 760); `lg` stays 940. The title is 18/800.
- Extract the focus trap, initial focus and restore, scroll lock and `#root` inert out of `Dialog.tsx` into `components/ui/useModalBehavior.ts`, as `useModalBehavior(ref, { open, onEscape, initialFocusRef })`. `Dialog` uses it, and so does `Sheet` (Task 5). `dialogStack.ts` stays as it is (push, pop and `isTopDialog` only).
- `ConfirmDialog`: default width 480, with a leading 36 px icon circle (`icon?: LucideIcon`).
- `Toaster`:
  - `TOAST_TTL_MS` becomes 6000.
  - The timer pauses on hover and focus.
  - Toasts take `actions?: {label, onClick}[]` (at most 2); the existing single `action` still works.
  - Position: bottom centre of `main`.
- `Skeleton`: add `kind: 'row' | 'card' | 'text'`.
- `QueryError`: add `kind: 'offline' | 'permission' | 'server' | 'conflict'`, with the board-38 copy, icons and action labels (Retry, Go back, Retry, Reload). When `kind` is absent, use offline if `!onlineManager.isOnline()`, otherwise server.
- `Breadcrumbs`: add `separator` (default "/"). The current segment is weight 700 with `aria-current="page"`.
- `TypeMark`: sizes 24, 32, 36 and 40 (radii 6/9/10/11, glyphs 9/12/14/16).
  - `typeMarks.js` has 21 types today (`:2-24`) and keeps them.
  - Add the display-only marks `daily` (glyph: CalendarDays icon) and `snippet` (glyph "</>") for Today and Snippets. They are not object types.

- [ ] **Step 1: Write the failing tests** (extend the existing test files):
  - `Toaster`:
    - Fake timers: a success toast is present at 5999 ms and gone at 6001.
    - `mouseEnter`, advance 10000: still present. `mouseLeave`, advance 6001: gone.
    - Two actions render as two buttons.
  - `Textarea`: "3 / 500"; over the limit, an alert with the too-long copy.
  - `QueryError`: `kind="permission"` → "You don’t have access" + "Go back"; offline when `onlineManager` is offline.
  - `Breadcrumbs`: the separator appears between items, not after the last.
  - `Button`: `shortcut` → the accessible name contains "Archive E".
  - `Chip`: with `onClick`, it renders a button with `aria-pressed`.
  - `Dialog`: the existing tests still pass after the `useModalBehavior` extraction (no edits).
- [ ] **Step 2:** Run `npx vitest run src/components --maxWorkers=4`. Expected: the new tests FAIL.
- [ ] **Step 3:** Implement. Existing props keep working; only tests that assert the 4000 ms TTL change.
- [ ] **Step 4:** Run the full suite, `npm run lint:css` and `npm run check:css`. Expected: PASS. Set the budget.
- [ ] **Step 5:** Commit: `feat(ui): restyle primitives to the Penpot component library`.

### Task 4: New form and feedback primitives

**CSS allowance:** +5 KB.

**Files:**
- Create, each with `.css` and `.test.tsx`, in `components/ui/`: `Switch.tsx`, `Checkbox.tsx`, `Radio.tsx` (with `RadioGroup`), `SegmentedControl.tsx`, `Avatar.tsx`, `ProgressBar.tsx`, `Banner.tsx`, `Tooltip.tsx`, `Menu.tsx`.
- Refit `components/OfflineBanner.tsx` and `UpdatePrompt.jsx` onto `Banner`.

**Interfaces:**
- `Switch({ checked, onChange(next), label, stateLabel?, size?: 'md'|'sm', disabled })`:
  - `<button role="switch" aria-checked>`.
  - Track 44×24, or 40×22 for sm.
  - `stateLabel` shows "On" or "Off" text.
- `Checkbox({ checked, onChange, label, labelHidden?, size?: 18|20, indeterminate? })`: a native input, visually replaced.
- `RadioGroup({ legend, name, value, onChange, options: {value, label, disabled?}[] })`: a `<fieldset>` + `<legend>`.
- `SegmentedControl({ label, value, onChange, options: {value, label, count?}[], size?: 'md'|'sm' })`: `role="radiogroup"` with radio buttons and roving arrow keys.
- `Avatar({ name, email?, size?: 24|32|40|64, label? })`: initials from `name`, falling back to `email`. The colour is a stable hash over 6 accent hues. Decorative (`aria-hidden`) unless `label` is given.
- `ProgressBar({ label, value?, valueText? })`: `role="progressbar"`. With no value it is indeterminate and has no `aria-valuenow`.
- `Banner({ tone: 'offline'|'online'|'update'|'warning'|'info', children, action?, onDismiss? })`: `role="status"`, or `alert` for warning.
- `Tooltip({ label, shortcut?, children })`:
  - Appears on hover after 500 ms, and immediately on focus.
  - Sets `aria-describedby` on the child; Escape hides it.
  - `IconButton` swaps its `title` for a `Tooltip`.
- `Menu({ trigger: (props) => ReactNode, items: ({ id, label, icon?, shortcut?, danger?, onSelect } | 'separator')[], align? })`:
  - The WAI-ARIA menu button pattern: arrow keys, Home/End, first-letter type-ahead, and Escape returning focus to the trigger.
  - Danger items come last, after a separator, with class `ui-menu-item--danger`.

- [ ] **Step 1: Write the failing tests:**
  - `Switch`: click and Space toggle `aria-checked`.
  - `RadioGroup`: renders a legend; arrow keys move the selection.
  - `SegmentedControl`: ArrowRight selects the next option and calls `onChange`.
  - `ProgressBar`: value 64 → `aria-valuenow` 64; indeterminate → no valuenow.
  - `Tooltip`: focus shows it, with `aria-describedby`; Escape hides it.
  - `Menu`:
    - Enter on the trigger opens it and focuses the first item.
    - ArrowDown moves; Escape closes and refocuses the trigger.
    - Selecting calls `onSelect` and closes.
    - The danger item has the danger class.
  - `OfflineBanner.test.tsx` still passes, and the banner now renders `.ui-banner`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Update `IconButton.test.tsx` to find the tooltip by role.
- [ ] **Step 4:** Run the full suite, lint and the CSS checks. Expected: PASS. Set the budget.
- [ ] **Step 5:** Commit: `feat(ui): Switch, Checkbox, Radio, SegmentedControl, Avatar, ProgressBar, Banner, Tooltip, Menu`.

### Task 5: Sheet, AdaptiveDialog and the data-display primitives

**CSS allowance:** +4 KB.

**Files:** create, in `components/ui/`, with tests: `Sheet.tsx`, `AdaptiveDialog.tsx`, `ObjectRow.tsx`, `FilterBar.tsx`, `Highlight.tsx`, `NavItem.tsx`, `Table.css` (class `ui-table`).

**Interfaces:**
- `Sheet({ open, onClose(reason: 'escape'|'scrim'|'drag'|'close-button'), title, detent?: 'medium'|'large', leading?, trailing?, children })`:
  - Uses `useModalBehavior` (Task 3).
  - Medium is 60% of the viewport height; large is `calc(100% - 84px)`.
  - The grabber is 37×5, 8 px from the top, and is a `<button aria-label="Resize sheet">`; Enter toggles the detent.
  - A pointer drag on the grabber of more than 80 px down, or faster than 0.5 px/ms, closes it with reason `'drag'`.
  - The top radius is `--pks-radius-sheet`; bottom padding is `env(safe-area-inset-bottom)`.
- `AdaptiveDialog(props)`: renders a `Sheet` when `useIsMobile()` is true, otherwise a `Dialog`, with the same props.
- `ObjectRow({ object: { id, title, type, updated_at, is_pinned?, link_count?, shared? }, meta?: string, selected?, href, trailing?, size?: 'md'|'sm' })`:
  - md is 60 px with TypeMark 36; sm is 44 px with TypeMark 24.
  - Meta defaults to "<Type label> · <relative updated>". List rows don't include domain or tags (`LIST_COLS`, `data/objects.ts:14`), so the design's "Domain · #tags" meta is only shown where a caller passes `meta`.
  - The title ellipsizes, with the full text in `title`.
- `FilterBar({ label, chips: {id, label, onRemove?, onOpen?}[], onClearAll?, children? })`:
  - `role="group"`. A chip's remove button is named "Remove filter <label>".
  - Chips apply instantly.
  - Wraps on desktop; scrolls sideways at ≤ 768 px.
- `Highlight({ text })`: renders a `ts_headline` snippet. Only literal `<b>` and `</b>` tokens become `<mark>`; anything else is text. Never `dangerouslySetInnerHTML`.
- `NavItem({ to, label, icon, shortcut?, count?, countLabel?, collapsed?, end?, isActive? })`:
  - A `NavLink`, 36 px.
  - Active means `aria-current="page"`, weight 600, a tint and a 3×20 bar.
  - The count is a pill and is part of the accessible name ("Alerts, 7 unread").
  - `isActive?(pathname)` overrides prefix matching.

- [ ] **Step 1: Write the failing tests:**
  - `Sheet`:
    - Escape → `'escape'`; a scrim click → `'scrim'`; a 100 px drag on the grabber → `'drag'`.
    - Focus returns to the opener.
    - Enter on the grabber toggles `data-detent`.
  - `AdaptiveDialog`: mobile `matchMedia` → `.ui-sheet`; desktop → `.ui-dialog`.
  - `Highlight`:
    - `"a <b>rank</b> b"` → one `mark` with "rank".
    - `"<script>x</script>"` → literal text, no script element.
    - `"<b>unclosed"` → text.
  - `ObjectRow`: a 200-character title is in the `title` attribute.
  - `FilterBar`: the remove button is named "Remove filter Type: Note"; Clear all calls its handler.
  - `NavItem`: `count={7} countLabel="unread"` → the name contains "7 unread"; `isActive` overrides `aria-current`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite, lint and the CSS checks. Expected: PASS. Set the budget.
- [ ] **Step 5:** Commit: `feat(ui): Sheet, AdaptiveDialog, ObjectRow, FilterBar, Highlight, NavItem, table styles`.

**M1 PR:** push, open the PR, wait for green CI, merge.

---

## M2: shell (branch `redesign/m2-shell`)

### Task 6: Navigation config, shell, route metadata, routes and redirects

**CSS allowance:** +3 KB (`AppLayout.css` is rewritten).

**Files:**
- Move `components/AppShell.jsx` and `AppLayout.jsx/.css` to `src/features/shell/AppShell.jsx` and `AppLayout.jsx/.css`. `routeConfig.jsx` lazy-imports `features/shell/AppShell`. Update the a11y baseline entry for `AppLayout.jsx` in the same commit; Step 3 removes it.
- Create `src/features/shell/Sidebar.tsx`, `TopBar.tsx`, `routeMeta.ts` and `CrumbContext.tsx`.
- Rewrite `src/constants/navigation.js` as `navigation.ts`.
- Modify `src/routeConfig.jsx`.
- Remove the in-page `Breadcrumbs` from `features/object/Header.tsx:62`, `pages/Search.jsx`, `Import.jsx:149`, `AuditLogs.jsx:30` and `QuickCapture.jsx:83`.
- Tests: move `AppShell.test.jsx` to `src/features/shell/AppShell.test.jsx`; create `src/features/shell/Sidebar.test.tsx`, `TopBar.test.tsx`, `routeMeta.test.ts` and `src/test/routes.test.tsx`.

**Interfaces:**
- `navigation.ts`:
  - `NavItem = { id; to; label; icon: NavIconKey; keywords: string[]; group: 'primary'|'library'|'more'; shortcut?: string[]; mobileTab?: 1|2|3|4; tabLabel?: string; sidebar?: boolean }`.
  - Exports `NAV_ITEMS` and `NAV_GROUPS` (primary and library; `more` items appear only in the palette).
  - Primary:
    - home `/` "Home" (mobileTab 1)
    - search `/search` "Search" (shortcut mod K)
    - objects `/objects` "All objects" (mobileTab 2, tabLabel "Objects")
    - today `/today` "Today" (mobileTab 3)
  - Library: domainsTags `/settings/domains-tags` "Domains & tags", prompts, snippets `/snippets`, templates, trash, settings `/settings`.
  - More (`sidebar: false`, still in the palette):
    - notifications `/notifications` "Notifications" (mobileTab 4, tabLabel "Alerts")
    - newObject `/objects/new` "New object" (mod N)
    - capture `/quick` "Quick capture" (mod ⇧ Q)
    - integrations `/settings/integrations` "Integrations"
    - activity `/settings/activity` "Activity log"
    - import `/settings/data/import` "Import"
  - Every item in today's `constants/navigation.js:10-27` keeps a palette entry.
- `routeMeta.ts`: `ROUTE_META: { pattern: string; crumb: (params) => {label, to?}[]; mobileChrome: 'tabs'|'none' }[]`, plus `useRouteMeta(): { crumbs, mobileChrome }`.
  - It resolves with `matchPath` over `useLocation().pathname`, most specific pattern first.
  - `CrumbContext` provides `useSetCrumb(label)`, which an object page uses for its title. It overrides the last crumb while mounted.
  - Crumbs:
    - `/` → Home
    - `/objects` → All objects
    - `/objects/:id` → [All objects, <title>]
    - `/settings/:section` → [Settings, <label>]
    - library pages → [Library, <label>]
    - `/today` → [Today]
- `Sidebar` (in features/shell, so it may import features):
  - Logo, then the Capture button (216×40, gradient, Kbd mod ⇧ Q). It calls `useCapture().openCapture()` (Task 8); until Task 8 lands it navigates to `/quick`.
  - Primary items, then the "Pinned views" slot (`<SidebarPinnedViews/>` from Task 9; null until then), then "Library".
  - The Settings item uses `isActive` so it is not active on `/settings/domains-tags`, which belongs to the Domains & tags item.
  - User footer: Avatar 32, display name (falling back to the email's local part), email. It opens a `Menu`:
    - Profile
    - Theme: Light / Dark / System, through the existing `ThemeContext`
    - Keyboard shortcuts
    - Sign out
  - The collapse toggle (248 ↔ 56 px) is kept, still stored in `pks-sidebar-collapsed`.
- `TopBar`: 64 px.
  - The crumbs from `useRouteMeta()`.
  - A search trigger button (340×36, "Search or run a command…" + Kbd mod K) that calls `usePalette().open()` (Task 7; until then, the existing palette open).
  - The `NotificationCenter` bell.
  - The help `IconButton` "Keyboard shortcuts".
  - Hidden at ≤ 768 px. Until Task 19, the existing mobile header and drawer are kept.
- Global shortcuts keep their current behaviour: Ctrl+K, Ctrl+N, Ctrl+Shift+Q, Ctrl+Shift+S, and `?` (not while typing).
- Routes, in `routeConfig.jsx`. Explicit paths come before `/settings/:section?`, so they win:
  - `/objects`: `Dashboard` for now; Task 9 swaps it.
  - `/today`: Journal.
  - `/snippets`: PasteBin.
  - `/settings/integrations`: `Integrations`.
  - `/settings/activity`: `AuditLogs`.
  - `/settings/data/import`: `Import`.
  - `/settings/:section?`: `Settings`, until Task 15.
  - Redirects use `<Navigate replace>` and keep `search` and `hash`:
    - `/journal` → `/today`
    - `/paste` → `/snippets`
    - `/integrations` → `/settings/integrations`
    - `/audit-logs` → `/settings/activity`
    - `/import` → `/settings/data/import`
  - `HomeRoute` at `/`: if the search has any of `q, due, type, status, updated` (`useDashboardPage.js:88,238-241`), it redirects to `/objects` with the same search. Otherwise it renders `Dashboard`; Task 10 swaps in Home.

- [ ] **Step 1: Write the failing tests:**
  - `routes.test.tsx` (MemoryRouter with the route arrays, ProtectedRoute mocked):
    - Each redirect lands on its target with `?x=1#h` kept.
    - `/?updated=7d&q=a` → `/objects?updated=7d&q=a`; `/` alone stays `/`.
    - `/settings/integrations` renders the Integrations heading, not Settings.
  - `routeMeta.test.ts`:
    - `/objects/abc` → crumbs [All objects, …].
    - `/settings/ai` → [Settings, AI].
    - `/objects/abc` → mobileChrome `'none'`; `/` → `'tabs'`.
  - `Sidebar.test.tsx`:
    - The nav is "Main navigation".
    - Order: Home, Search, All objects, Today, a "Library" heading, Domains & tags … Settings.
    - On `/settings/domains-tags` only "Domains & tags" has `aria-current`.
    - A 60-character display name renders initials, and the name has a `title`.
    - Collapsed, the labels are still accessible names.
  - `TopBar.test.tsx`:
    - A 200-character crumb sets `aria-current` on the last segment, and that segment truncates.
    - The search trigger opens the palette.
    - The help button is named "Keyboard shortcuts".
  - `src/test/navigation.test.ts`: every `to` from the old nav list (`/`, `/search`, `/quick`, `/objects/new`, `/paste`, `/journal`, `/prompts`, `/templates`, `/notifications`, `/audit-logs`, `/integrations`, `/import`, `/trash`, `/settings`) resolves, directly or through a redirect, to an item in `NAV_ITEMS`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Fix every importer of `constants/navigation`. Remove `features/shell/AppLayout.jsx` from the a11y baseline once it lints clean.
- [ ] **Step 4:** Run the full suite, `npm run lint`, `npm run typecheck`, `npm run lint:css` and `npm run check:css`. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `desktop-dark/02-home.png` and `desktop-light/l02-home-light.png` (shell only).
- [ ] **Step 6:** Commit: `feat(shell): Penpot sidebar and top bar, nav config, route metadata, redirects`.

### Task 7: One command palette

**CSS allowance:** +1 KB.

**Files:**
- Move `components/CommandPalette.jsx` to `src/features/shell/CommandPalette.tsx`, `.css` and `.test.tsx`.
- Create `src/features/shell/PaletteContext.tsx`.
- Delete `features/dashboard/components/DashboardCommandPalette.jsx` and its use.
- `eslint.a11y-baseline.js`: remove both palette entries in this commit.
- `pages/ObjectNew.jsx`: read `?title=`.

**Interfaces:**
- `usePalette(): { open(query?): void; close(): void; isOpen }`. The provider is in `AppLayout`. Ctrl+K toggles it on every route, including while typing.
- The palette is a `Dialog size="palette"`, or a large `Sheet` with no grabber at ≤ 768 px. It is an ARIA 1.2 combobox with `aria-activedescendant`.
- **Empty query:**
  - "Recent": the first 5 rows of `useObjectsPage(emptyPayload(), 0)`, where `emptyPayload()` (new, in `src/data/payloads.ts`) returns `buildRpcPayload(createEmptyFiltersOverride())` from `hooks/useDashboardSearch.js:13,74`.
  - "Suggested": New object (Ctrl N), Quick capture (Ctrl ⇧ Q), Open today, "Due soon" (`/objects?due=soon`; this replaces the dashboard palette's action at `DashboardCommandPalette.jsx:23`).
  - "Tips": "Type > to show commands only".
- **Query:**
  - "Objects": `useSearchResults({ ...emptyPayload(), search_query: q })`, debounced 150 ms, first 5. Each is an `ObjectRow size="sm"` with a `Highlight` of the title.
  - "Commands": `NAV_ITEMS` plus the actions, matched on label or keywords. A query starting with `>` shows Commands only.
- **No results:**
  - The search-x icon, "No matches for “q”", "Check the spelling, or try fewer words."
  - `Create “q”` is the default: it goes to `/objects/new?title=<q>`.
  - `Search everything for “q”` goes to `/search?q=<q>`.
- **Offline:**
  - The banner "You're offline. Showing commands and recent objects saved on this device."
  - Objects are hidden; Recent comes from the cache; Create is still offered.
- The footer reads "↑↓ move · ↵ open · Esc close".

- [ ] **Step 1: Write the failing tests:**
  - Ctrl+K from `/` opens it, and a second press closes it. Ctrl+K with focus in a textarea opens it.
  - "rank" → an Objects group; ArrowDown moves `aria-activedescendant`; Enter goes to `/objects/<id>`.
  - `>set` → only Commands, including "Settings".
  - "Integrations" and "Activity log" are findable.
  - No results → the first option is `Create “zzz”`, and Enter goes to `/objects/new?title=zzz`.
  - Offline → the banner, no Objects group, and Recent from preloaded data.
  - Closing it refocuses the opener.
  - `ObjectNew.test.jsx`: `?title=Hello` pre-fills the title.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite, lint and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `05-…`, `05b-…`, `mobile/m16-…` and `m17-…`.
- [ ] **Step 6:** Commit: `feat(palette): one palette with objects, recents, no-results and offline states`.

### Task 8: Capture dialog, notifications popover, shortcuts dialog, app states

**CSS allowance:** +2 KB, net of deleting the replaced `NotificationCenter.css` and `ShortcutsModal.css` rules.

**Files:**
- Create `src/features/capture/CaptureContext.tsx`, `QuickCaptureForm.tsx` (extracted from `pages/QuickCapture.jsx`) and `QuickCaptureDialog.tsx`.
- Modify `pages/QuickCapture.jsx` to render `QuickCaptureForm` in a `Page`.
- Move `components/NotificationCenter.jsx/.css` to `src/features/shell/NotificationCenter.tsx/.css`. Move `ShortcutsModal` the same way.
- Modify `pages/Notifications.jsx`, `components/ErrorBoundary.jsx`, `ConfigError.jsx` and `LoadingScreen.jsx`.
- Update `src/test/reviewGuards.test.ts:128-131`: point the notification-row guard at the new file and the new classes (`.notification-row` flex, `.notification-row--unread`), keeping its intent.
- Update the tests.

**Interfaces:**
- `useCapture(): { openCapture(): void }`, from `CaptureProvider` in `AppLayout`. Ctrl/⌘+⇧+Q calls it everywhere, replacing the navigation to `/quick`.
- `QuickCaptureDialog` is an `AdaptiveDialog size="capture"`:
  - The header is "Quick capture" + an Esc Kbd.
  - The body is `React.lazy(() => import('./QuickCaptureForm'))`, so the BlockNote chunk loads only when it opens (`check-bundle.mjs:15,37-41`).
- `QuickCaptureForm` keeps today's behaviour (`QuickCapture.jsx:32-56`):
  - Title and content are both required, with the same messages.
  - Draft restore stays.
  - Saving creates the object and the notification.
  - Field label "Title".
- Footer:
  - Switch "Capture another".
  - Kbd `mod ↵`.
  - Primary "Save".
- After saving:
  - In the dialog: toast "Captured" + "Open". With "Capture another" on, the form resets and stays open; otherwise it closes.
  - On the `/quick` page: navigate to the object, as today.
- **Left out:** Inbox, the URL unfurl, attachments, voice and image, and inline `#tag @domain` (Appendix A).
- `NotificationCenter`:
  - The bell `IconButton` (unread dot; count in its name) opens a `Popover` 420×620.
  - "Notifications", "Mark all read", and `SegmentedControl` Unread / All via `useNotificationsList(userId, filter)`.
  - Rows of 78 px: an icon tile, title, body, relative time and the unread state.
  - "See all notifications →" goes to `/notifications`.
  - Hidden at ≤ 768 px (the Alerts tab replaces it).
- `pages/Notifications.jsx`: the same rows, `SegmentedControl` and `LoadMore`. Each row **keeps** its "Mark read" / "Mark unread" action (`Notifications.jsx:109-111`).
- `ShortcutsModal`: a 940 px Dialog with three columns, "Anywhere / In an object / Lists". Rows come from `getAllShortcutRows()`, with each key in its own Kbd.
- App states (board 38):
  - `ErrorBoundary` fallback: "Something went wrong" / "This page hit an error. Your work is saved.", with Reload page and Go to Home.
  - `ConfigError`: "PKS couldn't start" + the env-var sentence.
  - `UpdatePrompt`: Banner update, "A new version of PKS is ready." + Reload.
  - `LoadingScreen`: Skeleton text.

- [ ] **Step 1: Write the failing tests:**
  - `QuickCaptureDialog.test.tsx`:
    - Ctrl+Shift+Q opens the dialog "Quick capture", including when focus is in a text input.
    - Save with an empty content shows today's required-field error.
    - Save with a title and content calls the mocked create, shows the toast "Captured" with "Open", and closes.
    - With "Capture another" on, after saving it stays open with an empty title.
    - Escape refocuses the Capture button.
    - The form module is not imported until the dialog opens: spy on the lazy factory.
  - `NotificationCenter.test.tsx`:
    - The popover is a dialog named "Notifications".
    - Unread filters.
    - "Mark all read" calls the mutation.
    - "See all" links to `/notifications`.
    - The bell's name includes "3".
  - `Notifications` page: a row's "Mark unread" calls the mutation.
  - `ShortcutsModal`: the three headings; `?` in a textarea doesn't open it.
  - `ErrorBoundary.test.jsx`: the new heading and both buttons.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement. Point the sidebar Capture button at `openCapture()`.
- [ ] **Step 4:** Run the full suite, lint, the CSS checks and `npm run build && npm run check:bundle`. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `06-…`, `36-…`, `39-…`, `38-…`, `mobile/m06`, `m18`.
- [ ] **Step 6:** Commit: `feat(shell): capture dialog, notifications popover, shortcuts dialog, app states`.

**M2 PR:** push, open the PR, wait for green CI, merge.

---

## M3: All objects, Home, Search (branch `redesign/m3-home-lists`)

The milestone CSS nets out: deletions happen in Task 9, then Task 10 adds Home's CSS.

### Task 9: All objects (the dashboard list moves to `/objects`)

**Files:**
- Move `src/features/dashboard/` to `src/features/objects/` (keep the hooks and logic). Create `AllObjectsPage.jsx`, `SidebarPinnedViews.tsx` and `savedViews.ts`.
- Update `lib/userStorage.js:18`'s import of `SAVED_FILTERS_KEY`.
- **Delete**, with their CSS, tests and their usages in `DashboardView`:
  - `DashboardHero`, `Trailhead`, `TrailheadRow`
  - `ActivityDrawer`, `ActivityPulse`
  - `DashboardQuickAddForm` and the FAB
  - `dashboard-mobile-quick-links`, `dashboard-scroll-progress`, the run-prompt banner
- Routes: `/objects` → `AllObjectsPage`. `/` also renders `AllObjectsPage` until Task 10, inside this same PR.
- Update `lib/keyboardMap.js` `DASHBOARD_SHORTCUTS`.

**Interfaces:**
- `AllObjectsPage` (boards 21 and 42): "All objects" + "<n> objects" (existing count).
  - **Layout switcher** (`SegmentedControl`): List (Stream), Gallery (the Card view, restyled as 270×314 cards with `cover_url` or a gradient) and Table. Keys 1/2/3 keep their meaning: List / Gallery / Table (`useDashboardKeyboard.js:154-156`).
  - **Filter row** (`FilterBar`):
    - Quick chips "Due soon" and "Updated 7 days" (today's presets, `DashboardView.jsx:192-229`).
    - The domain quick chips (today's pills, `:281-300`).
    - The active filter chips (today's `ActiveFiltersStrip`).
    - "+ Filter", which opens the existing `DashboardFilterPanel` in a Popover (desktop) or Sheet (mobile). The panel keeps its Apply button; chips apply instantly.
  - **Header actions:** the search Input (CommandBar), "Export" (the existing Export modal for filtered or selected rows, `DashboardView.jsx:151`), and a "View" `Menu` with Density Compact / Comfy (`:147-150`), "Save view…" and the saved views list with delete.
  - **Table:** `ui-table` (44 px rows, sentence-case headers, checkbox column). The List layout keeps `LinkedBar` link previews per row.
  - **Bulk action bar:** `BulkActionRibbon` as a bottom-centre 520×52 floating bar.
  - Pagination, j/k, Enter, x and the other list keys keep working.
- `savedViews.ts`: `useSavedViews(): { views: { id: string; name: string; filters: SavedFilters }[]; save(name, filters); remove(id) }`.
  - It reads and writes the existing `pks-saved-filters` key in its existing shape (`dashboardUtils.js:7,16`; `useDashboardPage.js:411-427`).
  - `/objects?view=<id>` applies that view's `filters`.
- `SidebarPinnedViews`: the "Pinned views" group, with `NavItem`s to `/objects?view=<id>`. Nothing renders when there are none. `Sidebar` renders it through a `pinnedViews` slot prop that `AppLayout` passes in.
- **Removed on purpose** (goes into the PR):
  - the quick-add form and the `/` hotkey (Capture covers it);
  - the FAB;
  - the dashboard command palette (Task 7);
  - the scroll-progress bar;
  - the Pending trailhead (drafts with a due date still show in Home's Due card);
  - the dashboard hero;
  - the Alt+1/2/3 trailhead shortcuts (the trailheads become Home cards);
  - the "Suggested next step: add a domain" hint.
  - The brief lists these merges in `requirements.md:65-76`.
- **Moves to Home (Task 10):** trending tags and recent links (ActivityPulse data).

- [ ] **Step 1: Write the failing tests:**
  - `AllObjectsPage.test.jsx`:
    - The heading is "All objects".
    - Key 3 → `role="table"` with columns Title, Type, Status, Due, Updated. Key 2 → Gallery.
    - "Due soon" is a pressed Chip after clicking, and the URL has `due=soon`.
    - Removing the active chip "Type: Note" updates the URL.
    - `?view=<id>` applies the saved filters.
    - Selecting 2 rows shows the bar "2 selected".
    - "View" → "Compact" sets the table density class.
    - "Export" opens the existing export dialog.
  - `SidebarPinnedViews.test.tsx`: 2 views → 2 links under "Pinned views"; 0 → no heading.
  - `savedViews.test.ts`: write `[{id:'a',name:'N',filters:{searchQuery:'x'}}]` to `pks-saved-filters`; `useSavedViews().views[0].filters.searchQuery === 'x'`.
  - `userStorage` test still passes (key unchanged).
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the move, restyle and deletions.
- [ ] **Step 4:** Run the full suite, lint, typecheck and the CSS checks. Expected: PASS, and `lintRules.test.ts:122-124` reports no unused classes. Record the bytes.
- [ ] **Step 5:** Add `/objects` and `/objects?layout=table` to `SCREENS`. Run the visual check against `21-…`, `42-…`, `mobile/m26`, `m29`, `m48`.
- [ ] **Step 6:** Commit: `feat(objects): All objects page with list, gallery, table, filter bar and pinned views`.

### Task 10: Home and the prompt "Use on…" link

**Files:**
- Create `src/features/home/HomePage.tsx`, `HomePage.css`, `HomePage.test.tsx` and `widgets/{TodayCard,ContinueCard,RevisitCard,RecentList,DueCard,ActivityCard,GettingStarted,FirstRun}.tsx`.
- Create `src/data/dueSoon.ts`, `src/lib/onboardingProgress.ts` and `src/hooks/useTrailheads.js` (moved).
- Modify `routeConfig.jsx`, `pages/PromptBank.jsx` and `features/object/hooks/useRunPrompt.ts` (only to call `markOnboarding('prompt')`).

**Interfaces:**
- `useDueSoon(userId): UseQueryResult<{ id, title, type, due_at }[]>`. It reads `knowledge_objects` directly: `is_deleted = false`, `due_at IS NOT NULL`, `due_at <= now + 7 days`, ordered by `due_at` ascending, limit 8. The search RPC orders by pinned and then updated (`baseline.sql:955`), so it can't supply soonest-first rows. Query key `['objects','dueSoon']`, under the persisted `objects` root.
- `onboardingProgress.ts`: `markOnboarding(step: 'prompt')` and `useOnboardingProgress(): { capture: boolean; organise: boolean; prompt: boolean }`.
  - capture: object total > 0, from `get_dashboard_stats.total`.
  - organise: at least one domain, from the taxonomy hook.
  - prompt: a localStorage flag `pks-onboarding-prompt`, set on a successful run.
  - No backend field exists for links or runs (`20260927000005_dashboard_rpcs.sql:96-106`).
- `HomePage` (boards 02 and 11):
  - Greeting "Good morning|afternoon|evening, <first name>", using the profile timezone hour. With no name it is "Good morning".
  - Subline "<Weekday, D Month> · <n> due today".
  - `GettingStarted` (compact, dismissible, key `pks-onboarding-dismissed`): Capture, Organise, Run a prompt.
  - Widget row:
    - **Today:** `useJournalDay(userId, today)`, the first 2 lines or "Nothing planned yet", and "Open today →".
    - **Continue:** `useResumeObject`, with "Open →" or "Nothing in progress."
    - **Revisit:** the Spark trailhead from `useTrailheads`, with Open and Later. Later shows the next candidate.
  - **Recent:** `SegmentedControl` All / Pinned over the first 7 rows of `useObjectsPage(emptyPayload(), 0)`. Pinned filters client-side. Rows are `ObjectRow`. "See all" goes to `/objects`.
  - **Due:** `useDueSoon`. Badge Overdue, Today or Soon; time "17:00", "Yesterday" or the weekday.
  - **Recent activity:** `useDashboardActivity` (it has only `trendingTags` and `recentLinks`, `data/dashboard.ts:17-28`). Links render as "Linked <A> → <B>" plus a relative time. Trending tags render as Chips that link to `/objects?tag=<id>`, or `?q=%23<name>` if the tag filter param doesn't exist. Check `useDashboardPage.js` for the param and use what it reads.
- `FirstRun` (total 0):
  - "Capture your first thought" + "Capture something" (`openCapture()`), "or Import notes" (`/settings/data/import`), and Kbd mod ⇧ Q.
  - `GettingStarted` tall.
  - **Left out:** the sample domain.
- **Offline:** cached data renders. A card whose query fails offline shows `QueryError kind="offline"` in that card only.
- **Prompts "Use on…"**, moved here because `/` no longer handles prompts:
  - `PromptBank.jsx:134-141` stops writing sessionStorage and navigating to `/`.
  - "Use on…" opens a Popover with a `Combobox` over `useSearchResults`, filtered to `applies_to_types` when that is set.
  - Choosing an object goes to `/objects/<id>?runPrompt=<promptId>`, which `useRunPrompt.ts:90-104` already handles.

- [ ] **Step 1: Write the failing tests:**
  - `HomePage.test.tsx`:
    - "Ana Kwarteng" at 09:00 Africa/Accra → "Good morning, Ana"; no name → "Good morning".
    - Due: yesterday → "Overdue"; today 17:00 → "Today" + "17:00"; +3 days → "Soon".
    - Pinned shows only `is_pinned`.
    - Total 0 → "Capture your first thought", and "Capture something" calls `openCapture`.
    - Offline with cached page data → Recent renders with no alert.
    - Offline with no activity cache → the Activity card says "You’re offline" and the others render.
    - A trending tag chip links to the All objects tag filter.
  - `dueSoon.test.ts` (supabase mock): the query uses `.order('due_at', { ascending: true })` and `.lte('due_at', …)`.
  - `PromptBank.test.jsx`: "Use on…" → choosing an object navigates to `/objects/o1?runPrompt=p1`; with `applies_to_types: ['note']` only note results are offered.
  - `routes.test.tsx`: `/` renders Home; `/?q=a` still redirects.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Add `{ name: 'home-first-run', path: '/', user: 'fresh' }` to `SCREENS`. Run the visual check against `02-…`, `11-…`, `mobile/m02`, `m15`.
- [ ] **Step 6:** Commit: `feat(home): Penpot Home; prompt "Use on" links to the object`.

### Task 11: Search

**Files:** `pages/Search.jsx`, `Search.css`, `Search.test.jsx`; `e2e/smoke.e2e.ts:58-60`.

**Interfaces (board 12):**
- An 840 px query Input (52 px) with a clear button.
- A `FilterBar` of the current filters: Type, Status, Domain, Tag, Updated, Due.
- "<n> results".
- Results are the snippet card, 840×100:
  - TypeMark 36.
  - The title with `Highlight`.
  - `snippet` with `Highlight`, falling back to `summary`.
  - Meta "<Type> · updated <relative>". The RPC rows have no domain (`baseline.sql:958-966`).
  - Virtualised as today.
- The right rail (264 px) has the "Tips" card.
- At ≤ 768 px: full width, scrolling chips, no rail.
- Keep the accessible names that e2e uses ("Search" field, the "Search results" list); otherwise update `smoke.e2e.ts` in this commit.
- **Left out:** semantic results, file text, saved searches, "why matched", sort.

- [ ] **Step 1: Write the failing tests:**
  - Snippet `"…<b>ranking</b>…"` → a `mark` with "ranking"; no snippet → the summary.
  - A Type filter → a removable "Type: Note" chip.
  - An empty query → EmptyState "Search your objects".
  - 0 results → "No matches for “q”" + "Clear filters".
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS. **Milestone CSS check:** `maxBytes` ≤ its M3 start value. If it isn't, stop and report.
- [ ] **Step 5:** Run the visual check against `12-…` and `mobile/m03`.
- [ ] **Step 6:** Commit: `feat(search): Penpot search with highlighted snippets and filter chips`.

**M3 PR:** push, open the PR, wait for green CI, merge.

---

## M4: object page (branch `redesign/m4-object`)

### Task 12: Object layout, header, meta chips, side panel frame

**Files:**
- `features/object/ObjectPage.tsx`, `.css`, `Header.tsx`, `MetaLine.tsx`, `InPlaceFields.tsx`, `SaveIndicator.tsx`.
- Create `MetaChips.tsx` and `SidePanel.tsx`.
- Tests: `features/object/ObjectPage.test.tsx`, `SaveIndicator.test.tsx`.
- `e2e/support.ts:99` (the `saveIndicator` locator), `smoke.e2e.ts` and `autosave-close.e2e.ts`.
- `eslint.a11y-baseline.js`: remove `ObjectPage.tsx` and `InPlaceFields.tsx`.
- `src/test/reviewGuards.test.ts:136`.

**Interfaces (board 03):**
- Layout: an editor column (680 px measure, 56 px left padding) and a 400 px `SidePanel`. Below 1280 px the panel becomes a drawer opened by "Details". For ≤ 768 px see Task 20.
- Header:
  - TypeMark 40.
  - `SaveIndicator`, top right, with board 38's copy: "✓ Saved", "Saving…", "Not saved: retrying (in N s)", "Offline: saved on this device", "View only".
  - Title 32/700.
  - Summary 15/400.
  - **Key points** stay editable under the summary (`InPlaceFields.tsx:54-59`).
- `MetaChips({ object, domains, tags, onAdd })`: status, domains, `#tags`, "Due <Fri 16 Oct>", and "+ Add".
  - Past 8 chips, it collapses to "+N more" (opens Properties).
  - The breadcrumb is set with `useSetCrumb(title)`.
- `SidePanel({ tabs, actions, mode? })`: an action row and `Tabs`. `mode` replaces the tab body. The active tab lives in `?panel=` (connections, properties, files, history).
- The page-error guard (`reviewGuards.test.ts:136` expects `ui-page-error` with `role="alert"`) is kept. Update the guard's literal only if the markup changes, and keep the same assertion intent.

- [ ] **Step 1: Write the failing tests:**
  - One h1 with the title.
  - The save state reads "✓ Saved".
  - `?panel=history` opens History.
  - A viewer sees "View only".
  - Key points are editable for owners.
  - `MetaChips`:
    - 15 tags → 8 chips + "+7 more".
    - "+ Add" → `onAdd('properties')`.
    - Due `2026-10-16T17:00Z` in Africa/Accra → "Due Fri 16 Oct".
  - Update `smoke.e2e.ts` and `autosave-close.e2e.ts` to the new save copy.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite, lint and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `03-…` and `l03-…`.
- [ ] **Step 6:** Commit: `feat(object): Penpot object layout, header, meta chips, side panel frame`.

### Task 13: Side panel tabs and actions

**Files:**
- `features/object/Links.tsx`, `LinkSearch.tsx`, `Properties.tsx`, `Taxonomy.tsx`, `Attachments.tsx`, `History.tsx`, `ExportPanel.tsx`, `Header.tsx`.
- Tests: `features/object/Sidebar.test.tsx`, `ObjectPanels.test.tsx`.
- `e2e/smoke.e2e.ts:72-74,94-100`; `e2e/conflict.e2e.ts:63,89`.

**Interfaces:**
- **Action row:**
  - Pin (`aria-pressed`).
  - Share.
  - "Run prompt" (primary; also Ctrl+Shift+R).
  - Export (`Menu`): Markdown, HTML, PDF (print), Word, JSON, Text, then "More export options…", which opens the existing `ExportPanel` content (template choice) in a Dialog.
  - ⋯ (`Menu`): Duplicate (`Header.tsx:45-47`), Version history **H**, Files **F**, separator, then "Move to Trash" as the danger item.
- **Connections:**
  - "Links out · N" and "Backlinks · N" cards (title, type).
  - The suggestion bar "✦ Suggested link: “<title>”  Add · ✕", one at a time.
  - "+ Link to…" is the restyled `LinkSearch` as a `Combobox`. Keep the field's accessible name "Search objects to link", or update `smoke.e2e.ts:72-74`.
  - **Left out:** the graph, unlinked mentions, `[[`, context snippets.
- **Properties:**
  - A label/value grid: Status and Type (`Select`); Domain and Tags (Taxonomy restyled as the design's Tag input, with today's **suggested tag** chips, `Taxonomy.tsx:72`, as `tone="ai"` Chips with Add); Due and Reminder (native `datetime-local` in `Input`, helper "<timezone> (your timezone)"); Source and Cover URL.
  - Empty optional fields hide behind "+ Add property".
  - **Left out:** the custom date picker, Exclude from AI.
- **Files:** the drop zone; rows with an extension tile, name, size or `ProgressBar` or error (`role="alert"`); Download; Remove (ConfirmDialog).
- **History:**
  - "Version history" + "Save version".
  - Rows with dots, author and relative time. The selected row shows "Restore version N" and "Copy text".
  - The "Recent runs" list.
  - Keep `id="version-history"` and the `HISTORY_ANCHOR` export (`History.tsx:4`).
  - **Left out:** the diff.
- **e2e:**
  - In `smoke.e2e.ts:94-100` replace the "Delete" button with ⋯ → "Move to Trash".
  - In `conflict.e2e.ts`, navigate with `?panel=history` (or click the History tab) before asserting `#version-history li` is visible. Inactive tab panels are `hidden` (`Tabs.tsx:75`).

- [ ] **Step 1: Write the failing tests:**
  - `features/object/ObjectPanels.test.tsx`:
    - Tab order: Connections, Properties, Files, History; ArrowRight moves.
    - "Backlinks · 2".
    - Suggestion Add → mutation, then the next suggestion.
    - Source hidden until "+ Add property" → Source.
    - The Files error row is an alert with "Too large".
    - "Restore version 3" → restore(3).
    - A suggested tag chip Add → the tag mutation.
  - `features/object/Sidebar.test.tsx`:
    - The ⋯ menu ends with "Move to Trash" (danger) and contains "Duplicate".
    - Export has 6 formats + "More export options…".
    - Pin toggles `aria-pressed`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement and update the e2e specs.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `13-…`, `17-…`, `18-…`.
- [ ] **Step 6:** Commit: `feat(object): connections, properties, files, history tabs; action row and menus`.

### Task 14: AI mode, Share dialog, conflict banner, New object

**Files:**
- `features/object/AiPanel.tsx`, `SharePanel.tsx`, `ConflictBar.tsx`.
- `pages/ObjectNew.jsx`. `ObjectForm.css` keeps the `object-form*` rules that `QuickCaptureForm` still uses (`QuickCapture.jsx:86-104`); delete only the rules that are unused afterwards.
- Tests: `AiPanel.test.tsx`, `ConflictBar.test.tsx`, `ObjectNew.test.jsx`.
- `e2e/smoke.e2e.ts:33` (`.notion-title-input`); `e2e/conflict.e2e.ts`.

**Interfaces:**
- **AI mode (board 14).** "Run prompt" sets `SidePanel mode=<AiPanel/>`, titled "✦ Run a prompt", with ✕ returning to the tabs; a large Sheet on mobile. The part-2 Dialog wrapper is removed. All existing controls stay (`AiPanel.tsx:16-28,85,103-115,163,196-215`):
  - the Bank / Custom source tabs;
  - the prompt `Select` and editable prompt text;
  - the Provider and Model `Select`s;
  - Run;
  - "Save run only" and "Save as new object";
  - SynthesizeCta with its template select.
- Output: a card with the "AI-written" Badge and the full text. **Nothing streams**: the edge function returns one JSON (`supabase/functions/run-prompt/index.ts:355`), so there is no Stop and no caret.
- Truncation: the two toasts today (`useRunPrompt.ts:204-205`) become `Banner tone="warning"` in the panel, set from the response's `truncated` and `output_truncated` fields.
- The quota-exceeded error maps to the Banner "Daily AI limit reached (on the app key). Resets at midnight, or add your own key.", linking to `/settings/ai`.
- **Left out:** streaming, Stop, "Append to note", extra context objects, the usage and quota line. `usage_counters` has no client read policy (`20260928000001_usage_counters.sql:10-11`).
- **Share (board 15):** `AdaptiveDialog` 560 px.
  - The invite row: email, role Select (Can view / Can edit), "Send invite".
  - "People with access" (Avatar, email, role; Owner static; Remove).
  - "Pending invites" with **Cancel** (revoke), since these exist (`SharePanel.tsx:35`, `useShares.ts:74-77`).
  - "Public link — Coming later" with a disabled Switch.
  - **Left out:** Resend, role change after invite, display names. The data doesn't support them.
- **Conflict (board 16 copy, inline):** the save queue exposes only the local pending text (`save/saveTypes.ts:10-36`), so the design's two-pane modal can't be built. `ConflictBar` stays an inline, non-blocking bar restyled as `Banner tone="warning"`.
  - Copy: "This object changed somewhere else. Nothing has been overwritten."
  - Actions: **Keep mine**, **Take theirs** (today's "Load theirs"), and **View their version**, which switches `?panel=history` (today's History link, `ConflictBar.tsx:43-53`).
  - Footnote: "Whichever you pick, the other stays in version history."
  - Keep `.conflict-bar` on the root and `HISTORY_ANCHOR`.
- **New object:** the object layout.
  - The editor column holds the title and body.
  - A side panel with one "Properties" tab holds the type, template picker and fields, Domain & Tags.
  - "Create" is primary in the panel action row.
  - Keep `?template=` and `?title=`.
  - Keep the title input's class `notion-title-input`, or update `smoke.e2e.ts:33`.

- [ ] **Step 1: Write the failing tests:**
  - `AiPanel.test.tsx`:
    - "Run prompt" replaces the tablist with the region "Run a prompt"; ✕ restores the tabs and focuses "Run prompt".
    - A response with `truncated: true` shows the warning Banner, not a toast.
    - Quota error → the limit Banner with its link.
    - The Custom source tab and the Provider select are present.
    - `?runPrompt=p1` preselects p1.
  - `ConflictBar.test.tsx`:
    - `role="alert"` with the new copy.
    - "Take theirs" calls load-theirs.
    - "View their version" sets `panel=history`.
  - `SharePanel` test: a pending invite row has "Cancel", which calls revoke.
  - `conflict.e2e.ts`: the button "Take theirs" (renamed); keep the version-history assertions with History open.
  - `ObjectNew.test.jsx`: title, type, Create; `?template=` applies its fields.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite, lint, the CSS checks and the build. Expected: PASS. **Milestone CSS check:** ≤ the M4 start value.
- [ ] **Step 5:** Run the visual check against `14-…`, `15-…`, `16-…` (copy only), `03b-…`.
- [ ] **Step 6:** Commit: `feat(object): AI panel mode, share dialog, conflict banner, new object layout`.

**M4 PR:** push, open the PR, wait for green CI, including the conflict e2e and the 5× autosave-close repeat. Merge.

---

## M5: settings and library (branch `redesign/m5-settings-library`)

The milestone CSS nets out. Task 15 deletes `Settings.css`, `Integrations.css`, `AuditLogs.css` and `Import.css` as it moves those pages, before Tasks 16 and 17 add CSS.

### Task 15: Settings shell and section routing

**Files:**
- Create `src/features/settings/SettingsLayout.tsx`, `.css`, `.test.tsx`, and `sections/{Profile,Appearance,DomainsTags,Ai,Data,Integrations,Activity,ImportWizard}Section.tsx`.
- Move the markup as-is from `pages/Settings.jsx`, `Integrations.jsx`, `AuditLogs.jsx` and `Import.jsx`, then delete those pages and their CSS.
- Modify `routeConfig.jsx`.

**Interfaces:**
- Routes under `SettingsLayout`:

  | Path | Label |
  |---|---|
  | `/settings/profile` | Profile |
  | `/settings/appearance` | Appearance |
  | `/settings/domains-tags` | Domains & tags |
  | `/settings/ai` | AI |
  | `/settings/integrations` | Integrations |
  | `/settings/activity` | Activity log |
  | `/settings/data` | Data & import: export & backup, install app, and a link card to Import |
  | `/settings/data/import` | Import (sub-nav highlights "Data & import") |

  - `/settings` redirects to `/settings/profile` on desktop. At ≤ 768 px it renders the section list.
  - An unknown section redirects to profile.
- `SettingsLayout`: the "Settings" heading, a 220 px sub-nav of `NavItem`s labelled "Settings", and an 872 px content column. Sections have an h2 and cards (r16, pad 24).
- Behaviour is unchanged in this task.

- [ ] **Step 1: Write the failing tests:**
  - `/settings` (desktop) → `/settings/profile`.
  - The sub-nav has 7 items in order, with `aria-current` on the current one.
  - `/settings/nope` → profile.
  - Mobile `/settings` → a list of 7 links.
  - `/settings/integrations` shows the integrations form; `/settings/data/import` shows the import controls with "Data & import" active.
  - `routes.test.tsx` redirects from Task 6 still pass.
  - Update `SmallPages.test.jsx`.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement the move and the deletions.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Commit: `feat(settings): routed settings sections with sub-nav`.

### Task 16: Profile, Appearance, Domains & tags, AI, Data

**Files:** `features/settings/sections/*` and `SettingsLayout.css`, with tests.

**Interfaces:**
- **Profile (board 30):**
  - Avatar 64 (initials), Name.
  - Email, read-only, with "✓ Confirmed" when the auth user is confirmed.
  - Timezone `Select` + `TimezoneSuggestion`, with "Used for “today”, due dates and reminders."
  - A Change password card (existing flow).
  - **Left out:** photo upload, account deletion.
- **Appearance:** theme as `RadioGroup` Dark / Light / System.
- **Domains & tags (board 29):** two cards.
  - Domains: name rows with Delete (ConfirmDialog); "+ New" opens an inline Input. The error for a case-insensitive duplicate is "“work” is already used by the domain “Work”.", checked against the loaded list.
  - Tags: "+ New", a "Filter tags" Input, and tag chips with Delete.
  - **Left out:** rename, counts, colours, nesting. Rename and counts don't exist today (`Settings.jsx:219-247`; `taxonomy.ts:11` selects `id, name`).
- **AI (board 04):** "Your API keys" lists every saved key as a row (name, provider label, "Key saved", Remove). Users can keep several named keys per provider (`Settings.jsx:515-560`).
  - The "Add a key" form: Name Input, Provider `Select`, "Paste API key" Input, "Save key".
  - The provider-disclosure info box, in the design's copy.
  - **Left out:** usage meters (no readable usage data), Replace, the default-provider switch, "include shared in Ask".
- **Data:** cards for "Export & backup" (existing), "Install app" (existing) and "Import notes →" (link to `/settings/data/import`).

- [ ] **Step 1: Write the failing tests:**
  - Appearance: Light → `<html data-theme="light">`.
  - Domains: "work" while "Work" exists → an alert with the copy, and no create call.
  - Tags: filtering "se" narrows the chips.
  - AI: two saved keys for the same provider show as two rows with their names; Remove calls delete for that id.
  - Profile: a long display name wraps (`overflow-wrap:anywhere` on the class), and the timezone select shows the current value.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `04-…`, `29-…`, `30-…`, `mobile/m34`, `m37`, `m38`, `m39`.
- [ ] **Step 6:** Commit: `feat(settings): profile, appearance, domains & tags, AI keys, data sections`.

### Task 17: Integrations, Activity log, Import wizard restyle

**Files:** `features/settings/sections/{Integrations,Activity,ImportWizard}Section.tsx`, with tests.

**Interfaces:**
- **Integrations (board 33):** "Webhooks — Send events to your own services." + "+ Add webhook" (the existing form in an `AdaptiveDialog`).
  - Cards: a status dot, URL, events, the enabled `Switch` with a state label, and a ⋯ `Menu` with Edit and Delete.
  - **Left out:** Send test (doesn't exist), the delivery log, health.
- **Activity (board 34):** rows grouped by day (Today, Yesterday, <date>): an actor dot, a sentence, the time in the profile timezone.
  - Filters stay **server-side**, as today (`data/auditLogs.ts:19-21`; `AuditLogs.jsx:35-44`):
    - the action `Select`;
    - a date `Select` with Last 7 days / Last 30 days / All / Custom. The presets set `dateFrom`; Custom shows the existing from and to inputs.
  - **Left out:** CSV, the actor filter.
- **Import wizard (board 32):** a stepper (Source → Upload → Preview → Import) with `aria-current="step"`.
  - Source: `RadioGroup` Markdown / CSV.
  - Upload: the file or paste.
  - Preview: the count and the first 10 titles in `ui-table`.
  - Import: `ProgressBar` while inserting, then a summary.
  - Uses the existing parse and insert functions. The footer has Back and the primary button.

- [ ] **Step 1: Write the failing tests:**
  - Integrations: toggling the Switch → update with `enabled: false`, and the label "Off".
  - Activity: "Last 7 days" calls the list with `dateFrom` 7 days back; Custom shows two date inputs; rows sit under the "Today" and "Yesterday" headings.
  - Import:
    - Next is disabled until the source and content are set.
    - "3 notes found" for 3 parsed items.
    - Back keeps the content.
    - Import calls insert with the 3 items.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `32-…`, `33-…`, `34-…`, `mobile/m41`, `m42`, `m43`.
- [ ] **Step 6:** Commit: `feat(settings): integrations, activity log, import wizard restyle`.

### Task 18: Today, Snippets, Prompts, Trash, Templates; auth fit check

**Files:** `pages/Journal.jsx`, `PasteBin.jsx`, `PromptBank.jsx`, `Trash.jsx`, `Templates.jsx`, their CSS (deleted as replaced), `Auth.css`, tests; `e2e/smoke.e2e.ts:104`.

**Interfaces:**
- **Today (board 19):**
  - A 10-day date strip (‹ ›; a dot on days that have an entry, from `useJournalMonth`), plus a `SegmentedControl` Days / Month that keeps the month grid.
  - The editor card: the `daily` TypeMark, "Tuesday, 13 October", and the existing plain-text `Textarea` with its explicit **Save** button kept (`Journal.jsx:135`).
  - Side card:
    - "DUE TODAY": `useDueSoon` filtered to today.
    - "CHANGED TODAY": `useObjectsPage` with `date_from_f` and `date_to_f` set to today; these filter `updated_at` (`baseline.sql:187,897,948`).
  - **Left out:** checklists, @mentions, On this day.
- **Snippets (board 20):** "Snippets", "<n> snippets", "+ New snippet".
  - A 380 px list (title, relative time).
  - A 732 px detail: the `snippet` mark, title, "⧉ Copy" (clipboard + toast "Copied"), and a monospace `pre` editable as today.
  - **Left out:** languages, highlighting, Linked from.
- **Prompts (board 27):** a search Input, a 3-column card grid (name, description, `tags` as category Chips that filter), and "Use on…" (Task 10). The editor opens in an `AdaptiveDialog`.
- **Trash (board 28):** "Trash" + "Objects you moved to Trash".
  - A `ui-table`: checkbox, TypeMark 24, Title, "Moved to Trash" (relative `updated_at`), and Restore / "Delete forever".
  - "Delete forever" opens a ConfirmDialog (480 px, design copy) and keeps today's orphaned-file cleanup (`Trash.jsx:55-59`).
  - Restore shows the toast "“<title>” restored" with Open + Undo (re-trash).
  - "Load more" as today, with no totals (keyset list, `data/trash.ts:9-23`).
  - Keep the row class `trash-item`, or update `smoke.e2e.ts:104`.
  - **Left out:** the countdown, "Empty trash", counts.
- **Templates (board 24 layout):** a 300 px list and an 812 px detail with the existing Form design and Fields editors. Field rows: label, type `Select`, required `Checkbox`.
- **Auth** (01, 09, 10; PR #21): a fit check against `01-…`, `09-…`, `10-…`, `mobile/m01`, `m12`–`m14`. Fix sizes with `Input inputSize="lg"` and `Button size="lg"`. Don't add a non-functional "Keep me signed in".

- [ ] **Step 1: Write the failing tests:**
  - Journal:
    - 10 day buttons; a day with an entry is named "<date>, has an entry".
    - ‹ shifts by 10 days.
    - "Month" shows the grid.
    - Save calls the existing upsert.
  - PasteBin: Copy writes `navigator.clipboard` and shows the toast "Copied".
  - PromptBank: a category chip filters the cards.
  - Trash:
    - "Delete forever" → a dialog named `Delete “X” forever?`; confirming calls the RPC and the file cleanup.
    - Restore → the toast with Undo; Undo calls trash.
  - Templates: selecting one shows its fields.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS. **Milestone CSS check:** ≤ the M5 start value.
- [ ] **Step 5:** Run the visual check against `19-…`, `20-…`, `27-…`, `28-…`, `24-…` (layout), the auth boards, and `mobile/m10`, `m25`, `m32`, `m33`.
- [ ] **Step 6:** Commit: `feat(library): today, snippets, prompts, trash, templates; auth fit pass`.

**M5 PR:** push, open the PR, wait for green CI, merge.

---

## M6: mobile and close-out (branch `redesign/m6-mobile`)

### Task 19: Mobile shell

**CSS allowance:** +3 KB, net of deleting the drawer and the old bottom nav.

**Files:**
- Create `src/features/shell/MobileTabBar.tsx`, `MobileCaptureBar.tsx`, `MobileHeader.tsx`, `YouHub.tsx`, `useKeyboardOpen.ts`, with tests.
- Modify `features/shell/AppLayout.jsx/.css` (delete the drawer and the old bottom nav, `AppLayout.jsx:236-267`) and `designTokens.test.js`.

**Interfaces** (mobile-inventory §1):
- `useKeyboardOpen(): boolean`: true when `visualViewport.height < window.innerHeight - 150`.
- `MobileTabBar`:
  - A pill 274×62 (r31), `left: 16px`, `bottom: max(16px, env(safe-area-inset-bottom))`.
  - Tabs are the `NAV_ITEMS` with `mobileTab`, sorted, labelled with `tabLabel ?? label`. Each is 66×54 with a 22 px icon and a 10/600 label (800 when active) and an active pill.
  - Alerts has `count` from `useUnreadCount` and `countLabel="unread"`.
  - A separate 60×62 Search circle opens the palette.
  - `<nav aria-label="Tabs">`.
- `MobileCaptureBar`: 344×50, 12 px above the tab bar, "Capture a thought…", which calls `openCapture()`. No mic or camera.
- Chrome comes from `useRouteMeta().mobileChrome`:
  - `'tabs'` on `/`, `/objects`, `/today`, `/notifications`, `/snippets`, `/prompts`.
  - `'none'` everywhere else.
  - Both bars are hidden while `useKeyboardOpen()`.
- `--mobile-nav-offset`: `calc(154px + env(safe-area-inset-bottom))` with tabs, `env(safe-area-inset-bottom)` without. `main` gets `padding-bottom: var(--mobile-nav-offset)`.
- The scroll fade is a `pointer-events: none` gradient of `--pks-bg-app`.
- `MobileHeader`: a back pill "‹ <parent crumb>" (44 px), a 30/800 title, and an optional trailing slot.
- `YouHub` at `/you` (mobile only; desktop redirects to `/settings/profile`):
  - Avatar 64, name, email.
  - "Library": Domains & tags, Prompts, Snippets, Templates, Trash.
  - "Settings": Profile, Appearance, AI, Integrations, Activity log, Data & import.
  - Sign out.
  - Rows are 50 px. The Home avatar links to `/you` at ≤ 768 px.

- [ ] **Step 1: Write the failing tests** (mobile `matchMedia`):
  - The tabs read Home, Objects, Today, Alerts.
  - Alerts with 7 unread is named "Alerts, 7 unread".
  - `/objects/abc` has no "Tabs" nav.
  - A tap on "Capture a thought…" calls `openCapture`.
  - A `visualViewport` height of 400 (`innerHeight` 812) hides both bars.
  - `/you` shows both groups; desktop `/you` redirects to `/settings/profile`.
  - `designTokens.test.js`: `--mobile-nav-offset` contains `env(safe-area-inset-bottom)`.
  - A list page's `main` has `padding-bottom` set to `var(--mobile-nav-offset)`: assert on the CSS rule text.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Add `/you` to `SCREENS`. Run the visual check against `mobile/m02`, `m11`, `mobile-tab-bar`, `mobile-capture-bar`, `ml02-…`.
- [ ] **Step 6:** Commit: `feat(mobile): floating tab bar, capture bar, pushed headers, You hub`.

### Task 20: Object page on mobile

**Screen task:** CSS must not grow over the task.

**Files:** create `features/object/mobile/ObjectToolbar.tsx`, `ObjectSheets.tsx`, `.css`, with tests; modify `ObjectPage.tsx`.

**Interfaces** (M04, M05, M19–M24):
- At ≤ 768 px the side panel isn't rendered.
- Top bar: "‹ <parent crumb>", a centred `SaveIndicator`, Pin (44), and More (`Menu`: Version history, Files & export, Duplicate, Move to Trash).
- Header: TypeMark 32 + eyebrow "<TYPE> · <DOMAIN>"; title 26/800; `MetaChips` scrolls sideways.
- `ObjectToolbar`, a 281×58 pill:
  - "Links <n>" → the Connections Sheet (medium).
  - "AI" → the AI Sheet (large).
  - "Share" → the Share Sheet.
  - "Details" → the Properties Sheet (large).
  - Hidden while `useKeyboardOpen()`.
- More → the History or Files Sheets (large).
- Sheets reuse the Task 13 and 14 components. The Connections sheet has a `SegmentedControl` "Links out | Backlinks".

- [ ] **Step 1: Write the failing tests:**
  - No tablist; a toolbar with "Links 2", "AI", "Share", "Details".
  - "Details" → a dialog named "Details" with Status; closing it refocuses "Details".
  - More → "Version history" → a sheet named "Version history".
  - Keyboard open → the toolbar is hidden.
- [ ] **Step 2:** Run them. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the full suite and the CSS checks. Expected: PASS.
- [ ] **Step 5:** Run the visual check against `mobile/m04`, `m05`, `m19`–`m24`, `ml04`.
- [ ] **Step 6:** Commit: `feat(mobile): object page toolbar and sheets`.

### Task 21: Mobile screen pass and close-out

**Screen task:** CSS must not grow over the task.

**Files:** page CSS as needed; `features/objects/AllObjectsPage.jsx` (selection mode); `eslint.a11y-baseline.js`; `src/test/lintRules.test.ts`; `e2e/a11y.e2e.ts`; `css-budget.json`; docs.

- [ ] **Step 1:** Walk the mapped M-boards in the `mobile-dark` and `mobile-light` screens artifact: M01–M04, M06, M10, M11–M19, M25, M26, M29, M32–M34, M37–M39, M41–M43, M45, M48. Fix the differences, or record them in the PR.
  - M48 is drawn on Home in the design but is **mapped to All objects** (Home has no bulk actions). A 500 ms long-press on a row enters selection mode: the header "N selected · Cancel", with the bulk bar replacing the capture bar.
  - Test: in `AllObjectsPage.test.jsx`, a 500 ms held `pointerdown` → "1 selected".
- [ ] **Step 2:** a11y.
  - Remove the remaining files from `eslint.a11y-baseline.js` and fix their violations.
  - In `lintRules.test.ts`, change Task 1's guard to `expect(a11yBaseline).toEqual([])`.
  - Add `/objects`, `/today`, `/snippets`, `/templates`, `/settings/ai`, `/settings/domains-tags` and `/you` to `a11y.e2e.ts`.
  - Run `npm run lint`. Expected: 0 errors.
- [ ] **Step 3:** Run `npx vitest run --maxWorkers=4`, `npm run lint:css`, `npm run typecheck`, `npm run build`, `npm run check:bundle` and `npm run check:css`. Expected: all pass. The `lintRules.test.ts:122-124` unused-class test passes; `check:css --unused` only reports. Set the final `maxBytes`, and report the total against the 152,731 B baseline.
- [ ] **Step 4:** In CI with `A11Y_STRICT=1`: `chromium` and `a11y-mobile` show 0 serious or critical issues in both themes.
- [ ] **Step 5:** Docs.
  - Create `docs/design/penpot/README.md` with the screen map, Appendix A, and a ✓ or deferred status per board.
  - Add a status line to `docs/superpowers/specs/2026-11-16-phase-0b-ui-system-design.md`.
- [ ] **Step 6:** Commit: `chore(redesign): mobile pass, empty a11y baseline, final CSS budget, docs`.

**M6 PR:** push, open the PR, wait for green CI, merge.

---

## Appendix A: design boards not built by this plan

| Board(s) | Needs | Phase |
|---|---|---|
| 07, M07, M08 Inbox; Inbox nav, tab and widget; "Save to Inbox" | inbox status, AI suggestions | 3 / 4 |
| 08, M09 Ask; Ctrl+J | chunks, embeddings, RAG | 4 |
| 25, M30 Review; Home REVIEW widget | review queue | 5 |
| 22, 23, M27, M28 Board and calendar; real saved and pinned views | `saved_views` | 5 |
| 24, M36 Object types editor | `object_types`, property schema | 1 / 5 |
| 26, M31 Graph; local graph | graph queries | 2 |
| `[[` link menu, 03b, unlinked mentions, backlink snippets | wiki links | 2 |
| 13 diff view | version diff | 2+ |
| 16 two-pane conflict modal | server copy and author in the save queue | 2+ |
| 14 streaming, Stop, append, extra context | streaming edge function | 4 |
| 04, 14 usage meters and quota line; default provider; include shared | a usage read RPC; settings columns | 4 |
| 12 semantic, file text, saved searches, why-matched, sort | hybrid search | 1 / 4 |
| ObjectRow and Search domain and tag meta | list RPC with taxonomy | 1 |
| 05 `#` / `@` modes, Ctrl+Enter, G-chords | palette v2 | 1 |
| 06 inline `#tag @domain`, unfurl, attachments, voice and image; M06 accessory; mobile mic and camera | capture v2 | 3 |
| 11 sample domain | seed RPC | 3 |
| 02 onboarding "Link" step | link existence in stats | 2 |
| 19 checklists, @mentions, On this day; Journal as daily objects | daily notes | 3 |
| 20 languages, highlighting, Linked from | snippet type | 3 |
| 28 countdown, Empty trash, counts | `deleted_at`, purge, count RPC | 0c |
| 29 rename, counts, colours, nesting | taxonomy v2 | 5 |
| 30 avatar upload, account deletion | storage, deletion | later |
| 31, M40 capture and notification settings | capture and push infra | 3 |
| 33 send test, delivery log, health | webhook outbox | 0c |
| 34 CSV, actor filter | small; could be pulled in | 0c |
| 35, M44 Connected apps (MCP) | MCP + OAuth | 1 / 6 |
| 15 resend, role change, public link | sharing v2 | 6 |
| 37, M35 Shared with me; Home "Shared" segment | shared-list query | 6 |
| 17 custom date picker, Exclude from AI | picker; column | 5 |
| 40, M46 comments and co-editing; 41, M47 canvas | realtime, CRDT, tldraw | 6 |
| M05 graph segment, M08 swipe actions | the features above | 2 / 3 |
