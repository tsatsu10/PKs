# Penpot design: what the app builds

The Penpot file (pages "Screens · desktop" and "Screens · mobile") is described board by board in
[desktop-inventory.md](desktop-inventory.md) and [mobile-inventory.md](mobile-inventory.md). The
redesign plan (`docs/superpowers/plans/2026-11-24-penpot-ui-redesign.md`, milestones M1–M6) built
the boards whose data the client can already read. This page maps every board to its route and
task, and marks it **✓** (built) or **deferred** (left for the phase that adds its data; see
Appendix A).

Reference PNGs: `design/pks/objects/<mediaId>.png`; `design/pks/.../thumbnails/frame/*.json` maps a
board's frame id to its media id. The CI `screens` artifact (`e2e/screens.e2e.ts`) renders the routes in
its SCREENS list at 1440 and 375 px in both themes for comparison, plus three phone states a route
alone can't show: the object page's Details sheet (M19) and Connections sheet (M05), and All
objects in selection mode (M48). It doesn't render the other sheets and overlays (M06, M16, M17,
M20–M24). In CI the `a11y-mobile` project runs strict axe, both themes, over the Details,
Connections (Backlinks), Version history and Files & export sheets, selection mode, and the
palette, capture and shortcuts overlays. Their visuals, the AI and Share sheets, the edit conflict
banner, a real long press and the on-screen keyboard need a manual device pass.

"Code pass; screens check pending" marks a board built from the reference PNGs and code, waiting
for the M6 PR's `screens` artifact; "device check pending" marks one the artifact can't show.

## Screen map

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

**Mobile tabs (decision):** Home · Objects · Today · Alerts. Inbox and Ask don't exist yet; Alerts
gives Notifications an entry point, so (unlike mobile-inventory §1.3) Notifications is a tab root.
Nav config marks tabs with `mobileTab`, so later phases can swap Inbox and Ask in.

## Status per board

### Desktop

| Board | Status | Where / note |
|---|---|---|
| 01 Sign in | ✓ | `/login` (fit check, T18) |
| 02 Home | ✓ | `/` (T10); REVIEW widget deferred (phase 5) |
| 03 Object page | ✓ | `/objects/:id` (T12, T13) |
| 03b Object page, link added | deferred | wiki links (phase 2) |
| 04 Settings, AI | ✓ | `/settings/ai` (T16); usage meters and default provider deferred (phase 4) |
| 05 Command palette | ✓ | global (T7); `#` / `@` modes deferred (phase 1) |
| 05b Palette empty, no results, offline | ✓ | T7 |
| 06 Quick capture | ✓ | global, `/quick` (T8); inline tags, unfurl, attachments deferred (phase 3) |
| 07 Inbox triage | deferred | inbox status, AI suggestions (phase 3 / 4) |
| 08 Ask | deferred | RAG (phase 4) |
| 09 Create account | ✓ | `/register` (fit check, T18) |
| 10 Email confirmation, password reset | ✓ | fit check (T18) |
| 11 Home, first run | ✓ | `/` (T10); sample domain deferred (phase 3) |
| 12 Search | ✓ | `/search` (T11); semantic search, saved searches deferred (phase 1 / 4) |
| 13 Version history | ✓ | object side panel (T13); diff view deferred (phase 2+) |
| 14 AI panel | ✓ | object page (T14); streaming, append deferred (phase 4) |
| 15 Share | ✓ | object page (T14); resend, role change, public link deferred (phase 6) |
| 16 Edit conflict | ✓ | conflict banner (T14); two-pane modal deferred (phase 2+) |
| 17 Properties | ✓ | object side panel (T13); custom date picker deferred (phase 5) |
| 18 Files & export | ✓ | object side panel (T13) |
| 19 Today | ✓ | `/today` (T18); checklists, On this day deferred (phase 3) |
| 20 Snippets | ✓ | `/snippets` (T18); languages, highlighting deferred (phase 3) |
| 21 Saved view, table | ✓ | `/objects` Table (T9) |
| 22 Saved view, board | deferred | `saved_views` (phase 5) |
| 23 Saved view, calendar | deferred | `saved_views` (phase 5) |
| 24 Object types & properties | deferred | `object_types` (phase 1 / 5); its layout is reused by `/templates` (T18) |
| 25 Review | deferred | review queue (phase 5) |
| 26 Graph | deferred | graph queries (phase 2) |
| 27 Prompts | ✓ | `/prompts` (T18) |
| 28 Trash | ✓ | `/trash` (T18); countdown, Empty trash deferred (phase 0c) |
| 29 Domains & tags | ✓ | `/settings/domains-tags` (T16); rename, colours deferred (phase 5) |
| 30 Profile | ✓ | `/settings/profile` (T16); avatar upload, deletion deferred |
| 31 Capture & notifications settings | deferred | capture and push infra (phase 3) |
| 32 Import wizard | ✓ | `/settings/data/import` (T17) |
| 33 Integrations (webhooks) | ✓ | `/settings/integrations` (T17); send test, delivery log deferred (phase 0c) |
| 34 Activity log | ✓ | `/settings/activity` (T17); CSV, actor filter deferred (phase 0c) |
| 35 Connected apps (MCP) | deferred | MCP + OAuth (phase 1 / 6) |
| 36 Notifications | ✓ | bell popover, `/notifications` (T8) |
| 37 Shared with me | deferred | shared-list query (phase 6) |
| 38 App states | ✓ | global (T8) |
| 39 Keyboard shortcuts | ✓ | global (T8) |
| 40 Comments & co-editing | deferred | realtime (phase 6) |
| 41 Canvas | deferred | CRDT, tldraw (phase 6) |
| 42 Saved view, gallery | ✓ | `/objects` Gallery (T9) |

### Mobile (≤ 768 px; the ML* light boards share their dark board's layout)

| Board | Status | Where / note |
|---|---|---|
| M01 Sign in | ✓ | `/login` (T18 fit, T21 code pass; device check pending — the screens run is signed in) |
| M02 Home | ✓ | `/` with tab bar, capture bar, avatar → You (T19 code pass; screens check pending) |
| M03 Search | ✓ | the Search circle opens the palette (T19 code pass; device check pending); `/search` stays |
| M04 Object page | ✓ | top bar, toolbar (T20 code pass; screens check pending) |
| M05 Connections sheet | ✓ | Links sheet (T20 code pass; screens check pending); graph segment deferred (phase 2) |
| M06 Quick capture | ✓ | capture sheet (T8, T19 code pass; device check pending); keyboard accessory, mic, camera deferred (phase 3) |
| M07 Inbox | deferred | phase 3 / 4 |
| M08 Inbox sort sheet | deferred | phase 3 / 4 (swipe actions with it) |
| M09 Ask | deferred | phase 4 |
| M10 Today | ✓ | `/today` (T18, T21 code pass; screens check pending) |
| M11 You | ✓ | `/you` (T19 code pass; screens check pending) |
| M12 Create account | ✓ | fit check (T18) |
| M13 Email confirmation | ✓ | fit check (T18) |
| M14 Reset password | ✓ | fit check (T18) |
| M15 Home, first run | ✓ | `/` (T19 code pass; screens check pending) |
| M16 Command palette | ✓ | T7, T19 code pass; device check pending |
| M17 Palette empty, no results, offline | ✓ | T7, T19 code pass; device check pending |
| M18 Notifications | ✓ | `/notifications`, the Alerts tab (T19 code pass; device check pending — not in SCREENS) |
| M19 Details sheet | ✓ | T20 code pass; screens check pending |
| M20 Version history | ✓ | More → History sheet (T20 code pass; device check pending); diff deferred |
| M21 AI panel | ✓ | AI sheet (T20 code pass; device check pending); streaming deferred |
| M22 Share sheet | ✓ | T20 code pass; device check pending |
| M23 Edit conflict | ✓ | conflict banner (T14, T20 code pass; device check pending) |
| M24 Files & export | ✓ | More → Files sheet (T20 code pass; device check pending) |
| M25 Snippets | ✓ | `/snippets` (T18, T21 code pass; screens check pending); language chips deferred (phase 3) |
| M26 Saved view, list | ✓ | `/objects` List (T9, T21 code pass; screens check pending) |
| M27 Saved view, board | deferred | phase 5 |
| M28 Saved view, calendar | deferred | phase 5 |
| M29 Saved view, gallery | ✓ | `/objects` Gallery (T9, T21 code pass; screens check pending) |
| M30 Review | deferred | phase 5 |
| M31 Graph | deferred | phase 2 |
| M32 Prompts | ✓ | `/prompts` (T18, T21 code pass; screens check pending) |
| M33 Trash | ✓ | `/trash` (T18, T21 code pass; screens check pending); Empty trash deferred (phase 0c) |
| M34 Domains & tags | ✓ | `/settings/domains-tags` (T16, T21 code pass; screens check pending) |
| M35 Shared with me | deferred | phase 6 |
| M36 Object types | deferred | phase 1 / 5 |
| M37 Profile | ✓ | `/settings/profile` (T16, T21 code pass; screens check pending) |
| M38 AI & usage | ✓ | `/settings/ai` (T16, T21 code pass; screens check pending); usage meters deferred (phase 4) |
| M39 Appearance | ✓ | `/settings/appearance` (T16, T21 code pass; screens check pending) |
| M40 Notifications & capture settings | deferred | phase 3 |
| M41 Import wizard | ✓ | `/settings/data/import` (T17, T21 code pass; screens check pending) |
| M42 Integrations | ✓ | `/settings/integrations` (T17, T21 code pass; screens check pending) |
| M43 Activity log | ✓ | `/settings/activity` (T17, T21 code pass; screens check pending) |
| M44 Connected apps | deferred | phase 1 / 6 |
| M45 App states | ✓ | global (T8, T21 code pass; screens check pending) |
| M46 Comments & co-editing | deferred | phase 6 |
| M47 Canvas | deferred | phase 6 |
| M48 Bulk select | ✓ | mapped to `/objects` (T21 code pass; screens check pending; long press: device check pending): a 500 ms press on a row selects it; "N selected · Cancel"; the bulk bar replaces the capture bar |

## Appendix A: design boards not built by the redesign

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
