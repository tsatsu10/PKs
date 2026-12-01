# Mobile design inventory — Penpot page "Screens · mobile"

Source: 79 boards (48 dark M01–M48, 20 light ML*, 10 "Mobile / …" components, "Icons · Lucide").
Measurements come from the raw shape JSON (board-relative px, 375×812 frame). Colours are left out because the tokens already exist.
Conventions below: `x,y w×h`, `r` = corner radius, `t/w` = font-size/weight (font: Plus Jakarta Sans; code: JetBrains Mono 12/400).

---

## 0. Light variants (ML*)

- I diffed every ML board's geometry against its dark board. **All 20 have identical layouts.** The only difference is that the prototype hotspots (`Hotspot / …` rects) exist only on the dark boards.
- I checked ML04 visually: same structure, only the colours change.
- Conclusion: the ML boards add nothing structural. Theme is handled entirely by tokens. One small detail: the light scrim is `#0f172a@0.35` and the dark scrim is `#000@0.5`, so the scrim needs its own token per theme.

---

## 1. Mobile shell

### 1.1 Viewport and safe areas
- Frame is **375 × 812** (iPhone X/11 Pro class). The board corner r=44 is the device mask only, not a UI value.
- **Status bar:** 0–50 px (`Mobile / Status bar` 375×50, Dynamic Island 121×35 r18). Use `env(safe-area-inset-top)`, falling back to ~47–50 px.
- **First header row** sits at y=54 (Back / icon buttons, 44 tall). Large titles start at y=104–108. On Home and Today the eyebrow date is at y=62.
- **Home indicator:** 135×5 r3 at y=799, centred. The bottom chrome ends at y=782, so **30 px sits under the floating bars**. That maps to `max(env(safe-area-inset-bottom), 16px) + ~14px`.
- **Horizontal gutters:**
  - 16 px for chrome, cards and sheets' inner groups (343 wide).
  - 20 px for text and titles (335 wide).
  - List rows are inset 8 px (359 wide, r14) with 12 px inner padding, so content starts at x=20.
- **Bottom stack, from the bottom up:** home indicator gap (30) → tab bar row (62) → 12 gap → capture bar (50). Main content must reserve about **812−658 = 154 px** of bottom padding when both bars show.
- **Scroll fade** (`Mobile / Scroll fade`): 375×190 at y=622, sitting behind the bottom chrome. It is a linear gradient from bg@0 (top) to bg@0.95 at 60%. It is pointer-events:none, fixed, and always present under the floating bars.
- **Touch targets:**
  - Icon buttons are 44×44 (r22). Back pill is 44 tall.
  - Tab 66×54. Toolbar tool 68×50. Capture-bar mic and camera 44×44.
  - Rows are 64–72 tall. Settings items are 50 (single line) or 64 (two lines).
  - Primary buttons are 50–54 tall. Chips are 30–34 tall.
  - Smallest interactive element: 18×18 checkbox inside a 64-px row (the whole row is the target).

### 1.2 Type scale seen on mobile
- Large page title 30/800 (32/800 on tab roots Inbox, Ask, Today). Home greeting 28/800. Object title 26/800. Sheet title 20/800.
- Section label 12/800 UPPERCASE, letter-spaced (e.g. "RECENT", "PEOPLE WITH ACCESS"). Card eyebrow 11/800.
- Row title 16/600, row meta 13/400. Body 16–17/400. Button 16/700. Chip 13–14/600. Tab label 10/600, or 10/800 when active.

### 1.3 Tab bar (`Mobile / Tab bar`, variants Dark/Light × Home/Inbox/Today/Ask)
- **Shape:** floating pill **274×62, r=31**, at x=16, y=720 (bottom 782). Not full width.
- **Look:** fill surface@0.94, 1 px hairline stroke, drop shadow `0 10 28` (black .5 dark / .12 light). There is no backdrop-blur in the file.
- **Tabs:** 4 tabs, each **66×54, r=27**, inset 4 px. Order: Home, Inbox, Today, Ask.
  1. Home — Lucide `house`
  2. Inbox — `inbox`, with **badge**
  3. Today — `calendar-days`
  4. Ask — `sparkles`
- **Tab content:** icon 22×22 at tab top + 8. Label 10/600 at tab top + 33.
- **Active tab:** filled pill of accent@0.18 behind the tab (66×54 r27), label weight 800, icon and label in accent colour.
- **Badge:** 20×18, r9, accent fill, count 10/800. Sits on the icon's top-right (tab-relative x+38, y+3). Example: Inbox "7".
- **Search button** (`Mobile / Search button`): a separate floating circle **60×62, r=31**, at x=300, y=720 (10 px gap right of the tab bar). Icon `search` 22. Same material as the tab bar. It opens Search (M03) or the Command palette (M16).
- **No "You" tab.** The account, library and settings hub (M11) opens from the **avatar (40×40 r20, initials 14/800) at the top-right of Home** (layer name "Avatar (opens You)").
- **Where the tab bar shows:** tab roots (M02, M07, M09, M10), first-run Home (M15), and library list pages that keep the tab bar (M25 Snippets, M26–M29 Saved views, M32 Prompts, M35 Shared with me — all with Home active), plus bulk select (M48).
- **Where it is hidden:** object page, editor, canvas, graph, review, auth, palette, notifications, You hub and all settings pages (these are pushed "pages" with Back).

### 1.4 Capture bar (`Mobile / Capture bar`, variants Capture / Ask × Dark / Light)
- **Shape:** pill **344×50, r=25**, at x=16, y=658 (12 px above the tab bar). 1 px **accent stroke**, fill surface@0.97, shadow `0 8 24` (.45 / .12).
- **Contents, left to right:**
  - Leading 38×38 circle (accent gradient) at inset 6, holding `plus` (Capture variant) or `arrow-up` (Ask variant).
  - Placeholder 15/500: "Capture a thought…" or "Ask a follow-up…".
  - Right side: **Voice** 44×44 (`mic`) and **Camera** 44×44 (`camera`).
- **Behaviour:** a tap anywhere opens the **Quick capture sheet (M06)** (prototype hotspot). Mic means voice capture/dictation. Camera means photo/scan capture.
- **Ask variant:** used as the docked composer on Ask (M09). Arrow-up means send. It keeps mic and camera.
- **Where it shows:** every screen that shows the tab bar, except M09 (which uses the Ask variant) and M48 (where the bulk action bar replaces it).

### 1.5 Floating toolbar — object/editor (`Mobile / Floating toolbar`)
- **Shape:** pill **281×58, r=29**, centred (x=47), y=724 (bottom 782, same baseline as the tab bar). Fill surface@0.95, stroke, shadow `0 10 28`.
- **Tools:** 4 tools, each **68×50, r25**. Icon 20 at top + 7, label 10/700 at top + 30.
  - **Links N** (`link`, shows the count, e.g. "Links 3") → Connections sheet (M05)
  - **Ask AI** (`sparkles`) → Ask (M09) in the prototype. M21 shows an in-object AI sheet.
  - **Share** (`share`) → Share sheet (M22)
  - **Details** (`info`) → Details sheet (M19)
- On the object page it **replaces both the tab bar and the capture bar**.
- The top bar on the object page:
  - Back pill "‹ Home" (96×44)
  - Centred save state "✓ Saved" (13/700)
  - **Pin** icon button 44 (`pin`)
  - **More** icon button 44 (`ellipsis`) — the entry point for version history, files & export, comments and similar.

### 1.6 Sheets (bottom sheets)
- **Scrim** (`Mobile / Scrim`): full 375×812, covering the status bar too. Dark `#000@0.5`, light `#0f172a@0.35`. The page behind stays rendered.
- **Sheet:** full width 375, top corners **r=28** (r=[28,28,0,0]), runs to the bottom edge (under the home indicator).
- **Grabber** (`Mobile / Sheet grabber`): **37×5, r3**, centred (x=169), **8 px below the sheet top**. Fill text@0.3 dark / @0.2 light.
- **Header row:** title 20/800 at x=20, about 22–30 px under the sheet top. Right side holds **"Done"** (16/700, accent) or an `x` icon (18–24). The Capture sheet uses Cancel (left) · centred title · Save pill (right, 72×36 r18).
- **Inner content:** 16 px gutters. Grouped cards r=16. Primary buttons 343×50 r12 at the bottom.
- **Heights:** detents look content-driven. Sheet top y and height per board:

  | Sheet | Board | Top y | Height | Fraction of screen |
  |---|---|---|---|---|
  | Connections | M05 | 300 | 512 | ~63% (medium detent) |
  | Comments | M46 | 330 | 482 | ~60% |
  | Quick capture | M06 | 150 | 662 | ~82%, with keyboard |
  | Details | M19 | 150 | 662 | |
  | Files & export | M24 | 120 | 692 | |
  | Sort | M08 | 118 | 694 | |
  | History | M20 | 110 | 702 | |
  | Share | M22 | 96 | 716 | |
  | AI | M21 | 84 | 728 | large detent |

  Suggests two detents: **medium ≈ 60%** and **large ≈ 85–90%** (top 84–150).
- **Behaviour implied:**
  - drag the grabber to dismiss or resize
  - tap the scrim to dismiss
  - Done/X closes
  - the sheet scrolls internally
- **Inline confirm** (destructive action) is not a sheet. It is an in-flow card: M33 Confirm dialog 343×186 r22 with Cancel / Delete for good. M34 has an inline "Delete domain" card. It could be built as an action sheet.

### 1.7 Keyboard and input accessory
- `Mobile / Keyboard`: 375×291 at y=521 (system keyboard mock, with a suggestion strip). Its suggestion strip shows **domains** "@Reading @Research @Work" in capture and palette, and word completions in search. That is illustrative only.
- **Keyboard accessory row** (M06): 375×52 docked directly above the keyboard (y=469). It holds 44×44 tools:
  - `hash` (tag)
  - `at-sign` (domain)
  - `paperclip` (file)
  - `image`
  - `mic`
  - a right-aligned hint "Lands in Inbox" (12/600)
- Build note: a PWA needs the `visualViewport` API (or `interactive-widget=resizes-content`) to keep the accessory pinned above the keyboard.

### 1.8 Top headers (patterns)
- **Tab-root header** (Inbox, Ask, Today): large title 32/800 at y=70–80. Optional trailing pill action at the right: "Sort all ›" 100×36 r18, "All my notes ▾" scope 145×34 r17, or a calendar icon button 44. A sub-line 12–14/400–600 sits under the title.
- **Home header:** eyebrow date "TUE 13 OCT" 12/700 → greeting 28/800 → summary 15/400. Avatar at the top right.
- **Pushed page header:** Back pill "‹ <parent>" (17/600, accent, 44 tall) at y=54, plus an optional right text action at y=67. Examples: "+ New", "Edit view", "Select", "Done", "+ Add", "Mark all read", "2 hops". Then the large title 30/800 at y=104 and a subtitle 14/400 at y=148.
- **Search/palette header:** field 279–280×46–48 (r24 search / r14 palette) at y=58–60, with a trailing "Cancel" text button 16/600.
- **Selection header** (M48): "3 selected" 17/800 left, "Cancel" right (replaces the title row).
- **Back labels name the parent** ("‹ Home", "‹ You", "‹ Sign in", "‹ Phase 1 search"). This is a stack navigator with titled back.

### 1.9 Icon set — Lucide (`Icons · Lucide`, 46 icons, 24-grid, stroke ~1.67–1.83)
- archive, arrow-down-up, arrow-up, at-sign, bell, calendar-days, calendar, camera, check, chevron-down, chevron-left, chevron-right
- cloud-off, code, ellipsis, file-text, hash, house, image, inbox, info, link, lock, log-out
- message-square-text, mic, paperclip, pin, plus, rotate-ccw, search-x, search, settings, share, shield, sliders-horizontal
- smile, sparkles, square-check, square, sun-moon, trash-2, user, users, wifi-off, x
- **Sizes used:** 22 (tabs, search), 20 (toolbar, row trailing), 16–18 (inline, chevrons 14–18).
- **Most used:** chevron-right, sparkles, inbox, house, calendar-days, search, mic, plus, camera, pin, ellipsis.
- In the set but unused on screens: log-out, settings, user, chevron-left (Back uses a "‹" glyph in text).
- **Object TypeMark** (not Lucide): rounded square (40×40 r11 in lists, 32 r9 on the object page, 24 r6 in cards). It shows a letter glyph (N/D/M/R/S/B/"…) on a type-tinted background at 0.16 alpha.

---

## 2. Screens

### M01 · Sign in
- **Purpose:** authentication entry.
- **Layout:** no chrome. Decorative blurred ellipses (blur 90) in the top-left. Logo 52×52 r16. 3-line hero 30/800 ("Capture in 2 seconds. Find anything. Ask with sources."). Sub-line.
- **Components:**
  - labelled inputs 335×52 r14: Email; Password with "Show" toggle
  - "Forgot password?" link, right-aligned
  - CAPTCHA row 335×52 (check, "Verified — you're human")
  - primary "Sign in" 335×54 r10
  - "Sign in with a passkey" (text button, centred)
  - footer "New to PKS? Create an account"
- **Feature:** email/password and **passkey** sign-in, Turnstile CAPTCHA, password reveal, and links to M12 and M14.

### M02 · Home (tab: Home)
- **Purpose:** daily dashboard.
- **Layout:** date eyebrow, greeting, "3 things due today". Avatar (40) at the top right opens You (M11).
- **Cards:**
  - **Today card** 343×128 r22: accent stroke, blurred glow ellipse, "TODAY" eyebrow, 2 task lines (☐), "Open daily note ›".
  - Two half cards 166×100 r20: **Inbox** ("7 to sort ›") and **Review** ("2 of 5 · ≈ 3 min ›").
- **Recent:** "Recent" 20/800 with "See all". List rows 359×64 r14: TypeMark 40, title 16/600, meta "Domain · age" 13/400, optional trailing `pin` icon (pinned). Hairline dividers inset at x=74.
- **Chrome:** scroll fade, capture bar, tab bar (Home active), search button.
- **Interactions:** capture bar opens M06. The cards deep-link to Today (M10), Inbox (M07) and Review (M30). A long-press on a row enters bulk select (M48) — inferred.
- **Feature:** Home dashboard, pinned/recents list, daily note entry, inbox/review counters.

### M03 · Search
- **Purpose:** full-screen search (from the search button).
- **Layout:**
  - search field 279×48 r24 with `search`, query, caret, clear `x`, plus "Cancel"
  - **horizontal-scroll filter chips** 34 tall r17: All · Notes · Decisions · #search · Files (overflowing the right edge, so it scrolls)
  - result count line "3 notes · 1 command · 1 tag" 12/700
- **Results** 359×68: TypeMark, title 15/600, **highlighted snippet** "…exact titles must rank first…" 13/400. Mixed result kinds:
  - Command row (`chevron-right`, "Sort results by relevance")
  - Tag row (`hash`, "#ranking · 14 notes")
- **Keyboard:** up, with the return key labelled "search". No tab bar.
- **Feature:** global search with type/tag facet chips, snippets, and commands and tags inline.

### M04 · Object page
- **Purpose:** view/edit a note (the mobile equivalent of the desktop editor).
- **Top bar:** "‹ Home", centred "✓ Saved", Pin 44, More 44.
- **Header:** TypeMark 32 + eyebrow "NOTE · ENGINEERING" 11/800, title 26/800 (wraps to 2 lines).
- **Property chips** (30 tall r15, horizontal scroll, overflowing): "● Active" status, #search, #postgres, "Due Fri 16".
- **Body:** h2 19/800, paragraphs 17/400 with **inline wiki links** (accent, underlined), bullet list.
- **Floating toolbar:** Links 3 / Ask AI / Share / Details. Tab bar and capture bar are hidden. Scroll fade at the bottom.
- **Interactions:** Links opens M05. Ask AI opens M09 (prototype) or the M21 sheet. Share opens M22. Details opens M19. More opens history/files/comments. Back returns to Home.
- **Desktop mapping:** the right-hand side panel (properties/backlinks/AI) becomes **sheets from the floating toolbar**. Chips row = inline property summary.
- **Feature:** mobile object editor shell, autosave indicator, pin.

### M05 · Object — connections sheet
- **Purpose:** backlinks/mentions/graph for the current object.
- **Sheet:** medium (top 300, 512 h). Grabber. Title "Connections" 20/800 and `x`.
- **Segmented control** 335×36 r10, 3 segments 109×30 r8: "Backlinks 3" · "Mentions 2" · "Graph".
- **Backlink cards** 351×88 r16: TypeMark 32, title 15/700, context snippet 13/400 (2 lines).
- **AI suggestion row** 351×52 r16: "✦ Suggested: link 'Hybrid search (RRF)'" plus an **Add** action. Add goes back to the object (hotspot).
- **Feature:** backlinks plus unlinked mentions plus graph entry (Graph opens M31), and AI link suggestions with one-tap accept.
- **Desktop mapping:** backlinks panel → sheet with segmented tabs.

### M06 · Quick capture
- **Purpose:** fast capture from the capture bar.
- **Sheet:** top 150, 662 h, over Home with the scrim. Header is Cancel · "Capture" (centred 16/800) · Save pill 72×36. Save goes to Inbox (M07). Cancel goes to Home.
- **Body:**
  - "Title (optional)" placeholder 22/800
  - free text 17/400 with **inline #tags and @domain** parsing, and a caret
  - **link preview card** 335×72 r14 ("Spaced repetition for the rest of us", "ncase.me · saved as bookmark") — URL unfurl and auto-type as bookmark
- **Keyboard accessory** (above the keyboard): # · @ · 📎 · 🖼 · 🎙, plus the hint "Lands in Inbox".
- **Feature:** quick capture to Inbox, inline tag/domain syntax, URL unfurl, attachments/photo/voice from the accessory. Mobile replacement for the desktop quick-capture modal.

### M07 · Inbox (tab: Inbox)
- **Header:** "Inbox" 32/800, "Sort all ›" pill (opens M08), "7 captures · oldest 3 days".
- **Progress:** bar 335×6 r3 with "3 of 7 sorted today" 12/600.
- **Rows:** full-bleed 375×72 (not inset): TypeMark 40, title, source/age meta, trailing `chevron-right`.
- **Swipe-left on a row** reveals 2 actions, each 84×72: **Archive** (`archive`, neutral) and **Trash** (`trash-2`, red). The row slides −168 px.
- **Chrome:** capture bar, tab bar (Inbox active, badge 7), search button.
- **Feature:** inbox triage list, swipe actions, daily sorting progress.

### M08 · Inbox — sort sheet
- **Purpose:** one-at-a-time triage wizard.
- **Sheet:** top 118, 694 h, over Inbox.
- **Header:** "1 of 7" counter left, "Skip ›" right.
- **Item preview:** TypeMark, title 18/800, source "ncase.me · from share sheet", excerpt.
- **Label/value rows** (labels 13/700 at x=20, chips at x=96):
  - Type: Bookmark
  - Domain: "✦ Reading" ✓
  - Tags: #learning, "✦ #memory" ✓
  - Link: "✦ Weekly review" ✓
  - ✦ marks AI-suggested chips. ✓ means accepted (tap to accept).
- **Note card:** "✦ Suggestions only — tap ✓ to accept".
- **Buttons:** primary "Done · next" 335×54 (hotspot → object), plus a pair Archive / Move to Trash (160×48 each).
- **Feature:** guided inbox processing with AI-suggested type/domain/tags/links, and accept-per-chip.

### M09 · Ask (tab: Ask)
- **Header:** "Ask" 32/800, scope pill "All my notes ▾" (scope picker), and the meta line "✦ Claude Sonnet 5 · 6 runs left today" (model and quota).
- **Chat:**
  - user bubble right-aligned 275 wide, r=[20,20,6,20]
  - AI header: avatar 28 (sparkles), "PKS AI" 13/800, "AI-written" badge 74×22
  - answer 16/400 with **numbered citations [1][2][3]** (accent)
- **SOURCES list:** rows 343×44 r14, number chip 24 r7, title, chevron. The first one is highlighted (it corresponds to a tapped citation).
- **Action pills** 36 tall: "Save as insight" (accent), Copy, Retry.
- **Composer:** capture bar Ask variant ("Ask a follow-up…", arrow-up send, mic, camera).
- **Chrome:** tab bar (Ask active), search button.
- **Feature:** RAG chat over notes with scope filter, citations, sources, save answer as an Insight object, quota display.

### M10 · Today (tab: Today)
- **Header:** "October 2026" 13/700 above "Today" 32/800, with a calendar icon button 44 (month picker).
- **Week strip:** 7 day pills 45×64 r22 (weekday 12/700 + date 18/800). Selected = accent gradient pill. A dot under a day marks content.
- **Daily note:** "Tuesday, 13 October" 24/800, "✓ Saved".
- **Plan:** task rows 351×44 r10 with `square` / `square-check` (completed = strikethrough).
- **Notes:** free text with an @mention (accent).
- **On this day card** 343×52 r16 ("↺ On this day 2025: …").
- **Chrome:** capture bar, tab bar (Today active).
- **Feature:** daily note with week navigation, inline tasks, "on this day" resurfacing.

### M11 · You (library & settings)
- **Purpose:** the account hub. It replaces the desktop sidebar's library section and the settings nav.
- **Header:** "‹ Home" back (pushed from the avatar). Avatar 64 r32, name 22/800, email.
- **Library group** 343×250 r16 (iOS-style inset grouped list). Items are 50 tall: icon tile 30×30 r8, label 16/500, trailing value + "›" 15/400.
  - Domains & tags (12) → M34
  - Shared with me (1) → M35
  - Prompts (6) → M32
  - Snippets (42) → M25
  - Trash (12) → M33
- **Settings group:**
  - Appearance ("Dark") → M39
  - AI & usage ("14 of 20") → M38
  - Notifications → M40
  - Import & export → M41
- **Sign out:** button 343×50 r16 (destructive text).
- **Not listed here, but reached via "‹ You":** M36 (object types), M37 (profile), M42 (webhooks), M43 (activity), M44 (connected apps). The hub probably needs more rows, or a profile row on the avatar header (opening M37).
- **Feature:** library and settings index. No tab bar.

### M12 · Create account
- **Layout:** "‹ Sign in" back, title 30/800, subtitle "Free to start. Your knowledge stays yours."
- **Fields** 335×50 r12: Name, Email, Password. Helper "At least 10 characters. ✓ Long enough" (live validation).
- **Turnstile widget** 335×64 (check, "Success! You're human", CLOUDFLARE branding).
- **Actions:** primary "Create account", terms text, "Already have an account? Sign in".
- **Feature:** open signup with CAPTCHA and live password rules.

### M13 · Email confirmation
- **Layout:** "‹ Sign in" back. Illustration circle 72 (`inbox` 32). "Check your inbox". Body naming the email.
- **Buttons:** "Open email app" (primary) and "Resend link" (secondary), with a cooldown "You can resend in 0:42".
- **Hint card** (`info`): "Can't find it? Check spam…" + "Use a different email".
- **Confirmed state card:** check + "Email confirmed / Signing you in…" (auto sign-in).
- **Feature:** email verification flow, resend throttle, deep-link return.

### M14 · Reset password
- **Fields:** New password and Confirm password, each with inline validation ("✓ Long enough", "Passwords don't match.").
- **CAPTCHA expired card** (`rotate-ccw`, "Check expired or blocked…", "Try again").
- **Actions:** "Save password", note "You'll be signed out on your other devices."
- **Feature:** password reset with session revocation and the CAPTCHA error state.

### M15 · Home — first run
- **Same chrome as M02.** Greeting "Welcome, Ana".
- **Checklist card** 343×214 r22: "Get started" plus "1 of 3", progress bar, 3 steps:
  1. ✓ Capture a thought (done, with item name)
  2. Link two notes — "Type [[ in any note"
  3. Ask your notes a question
  - "Hide" link
- **Next step card** 343×112: "Next: link two notes", explanation, "Open note ›".
- **Section** "GETTING STARTED · SAMPLE NOTES" with sample rows (seeded content).
- **Feature:** onboarding checklist, next-step coach, seeded sample domain "Getting Started".

### M16 · Command palette
- **Purpose:** full-screen palette (the mobile version of desktop ⌘K).
- **Header:** input 280×46 r14 (accent focus ring) plus "Cancel". Keyboard up. No tab bar.
- **Sections:**
  - **OBJECTS** — results 359×72: TypeMark 36 r10, title with **match highlighting**, snippet, domain line 12/400. First row selected/highlighted.
  - **COMMANDS** — rows 48: icon tile 30 r8. "Ask: 'rank'" (sparkles), "Create 'rank' as a new note" (plus), "Go to tag #ranking" (hash).
  - **TAGS & DOMAINS** — chips: #ranking #search @Engineering.
- **Tip:** "start with > for commands, # for tags, @ for domains".
- **Feature:** universal palette with prefix modes, create-from-query, ask-from-query.
- **Note:** this overlaps with M03 Search. Decide whether the search button opens M03 or M16. Likely one component with chip filters (M03) plus palette sections (M16).

### M17 · Command palette — empty / no results / offline
- **Empty state:** placeholder "Search, or type > for commands".
  - RECENT list: rows 46, TypeMark 24.
  - SUGGESTED: New note (`plus`), "Open Inbox · 7" (`inbox`), "Open today's note" (`calendar`).
- **No-results card** 343×132 r18: `search-x`, "No results for 'quarterly okrs'", "Check the spelling, or create it.", button "Create 'quarterly okrs'".
- **Offline card** 343×92: `wifi-off`, "You're offline — Searching saved notes on this device only. AI answers are off."
- **Feature:** palette zero-state, create-on-miss, offline local search with AI disabled.

### M18 · Notifications
- **Purpose:** pushed page. "‹ Home" back plus "Mark all read".
- **Layout:** title 30/800. Filter chips (32 tall r16): All · Unread · 3 · Shares · Reminders.
- **TODAY / EARLIER sections:** rows full-bleed 375×72/68 with a round icon 36 r18 (users / calendar / sparkles / message-square-text / archive / trash-2), title 15/600 (unread) or 15/500 (read), meta, and an **unread dot** 10 at the right.
- **Kinds:** share received, reminder due, AI quota 80%, comment, import finished, trash purge warning.
- **Entry point:** not shown on Home. Probably via the bell / You / push. **Gap:** no bell icon placed in the Home header.
- **Feature:** in-app notification centre with filters and read state.

### M19 · Object — details sheet
- **Purpose:** the object properties panel.
- **Sheet:** top 150, 662 h, over the object page. Title "Details" plus "Done".
- **Properties card** 343×336 r16: label/value rows every 48 px (label 15/400 at x=32, value 15/600 at x=146):
  - Status ● Active
  - Type Note
  - Domain Engineering
  - Due
  - Reminder
  - Owner
  - Created
- **TAGS:** chips plus "+ Add tag".
- **ALSO KNOWN AS:** alias chips plus "+ Add name".
- **"+ Add property"** link.
- **Feature:** properties/metadata editor, tags, aliases, custom properties. Each value tap opens a picker (implied).
- **Desktop mapping:** the right side-panel "Details" tab.

### M20 · Object — version history
- **Sheet:** top 110, 702 h. "Version history" plus Done.
- **Version rows** 343×54 r12: name 15/700 + "who · when". "Current" carries a "Now" chip. The selected version is highlighted.
- **"CHANGES IN VERSION 7 VS CURRENT":** diff card with Removed (−) and Added (+) blocks 323×52 r8.
- **Buttons:** "Restore version 7" (primary) and "Save a named version" (secondary), with the note "Restoring keeps the current text as a new version, so you can undo."
- **Feature:** version list, inline diff, restore, named versions. Entry point: More menu.

### M21 · Object — AI panel
- **Sheet:** large (top 84, 728 h). "Run a prompt" plus `x`.
- **Prompt picker** 343×50 r12: `message-square-text`, "Summarize into key points", `chevron-down` (dropdown/sheet).
- **Context chips:** "This note", "+ Add notes".
- **Model line:** "Claude Sonnet · app key · 14 of 20 runs left today".
- **Output card** 343×330 r16: "✦ AI-written · check before using" chip, streamed bullets, **"Writing… Stop"** (streaming with cancel).
- **Actions:**
  - "Append to note" / "Save as new note" (165×50 each)
  - text actions Copy · Run history · Discard…
  - truncation warning "Input was shortened…"
- **Feature:** run saved prompts on an object, multi-note context, streaming, append/save, run history, quota.

### M22 · Object — share sheet
- **Sheet:** top 96, 716 h. "Share" plus Done.
- **Invite field** 343×50 with an inline **role dropdown** ("Editor ▾", 88×34 r10), then "Send invite" primary, then a success banner "Invite sent to …" (`check`).
- **PEOPLE WITH ACCESS card:** avatar 36, name/email, role ("Owner", "Viewer ›" → role picker).
- **PENDING INVITES:** "kofi@studio.gh · Editor · starts once confirmed" with Cancel.
- **Public link card:** "Public read-only link" with a switch 44×24.
- **Phase chip:** "Phase 6" (feature flag / roadmap marker).
- **Rate-limit note:** "Max 20 shares per hour…".
- **Feature:** per-object sharing (roles, invites, pending, public link). Gated to a later phase.

### M23 · Edit conflict
- **Purpose:** inline on the object page (not a sheet). Same top bar.
- **Conflict banner** 343×96 r16 (`info`): "Changed somewhere else — Kofi edited this note on another device while you were typing. Nothing is lost."
- **Segmented** "Your version | Their version" (343×40 r12).
- **Preview card:** Yours (+) and Theirs (−) blocks.
- **Buttons:** "Keep mine" / "Take theirs" (165×50), with the note "The version you don't keep is saved in history."
- **Feature:** sync conflict resolution UI (realtime/offline merge).

### M24 · Object — files & export
- **Sheet:** top 120, 692 h. "Files & export" plus Done.
- **ATTACHMENTS · 3 card:** file rows with icon tile 36 r10 (file-text/image/paperclip), name 15/600, meta ("1.2 MB · searchable"), `ellipsis` menu. One row is **uploading** ("Uploading… 64%", progress 120×4).
- **"+ Add file"** button, with limits "Up to 25 MB each. PDF, Word, text and images."
- **EXPORT THIS NOTE:** wrap chips Markdown · HTML · PDF · Word · JSON (single-select), then "Export as Markdown" primary.
- **Error toast inside the sheet:** "Couldn't upload ranking-notes.docx · Retry".
- **Feature:** attachments with upload progress, searchable PDFs, per-object export formats.

### M25 · Snippets
- **Purpose:** pushed from You ("‹ You"), with "+ New". Keeps the tab bar (Home active) and the capture bar.
- **Header:** title, plus "42 snippets · code and text you reuse".
- **Filter chips:** All · SQL · TypeScript · Shell · Text (horizontal scroll).
- **Snippet cards** 343×150/110 r16: TypeMark 24, title 15/700, language label 11/800 at the right, **code block** 315×88 r10 (JetBrains Mono 12), copy button 32×32 r8.
- **Feature:** snippet library with language filter and one-tap copy.

### M26 · Saved view — list
- **Header:** "‹ Home" back, "Edit view". Title "Reading list", "Saved view · 18 objects".
- **Filter chips** (30 tall, horizontal scroll):
  - "Type: Bookmark" (`sliders-horizontal` = filter editor)
  - "Status: Active"
  - "Sort: Due" (`arrow-down-up`)
- **Layout switch** segmented 343×38 r12, 4 tabs 82×32: List · Board · Calendar · Gallery.
- **Grouped sections:** "THIS WEEK · 4", "LATER · 14". Rows 64 with a trailing **checkbox** 18 r5 (task-like completion). "Overdue" meta is shown in bold/danger.
- **Chrome:** tab bar (Home active), capture bar.
- **Feature:** saved views (filters, sort, grouping) with 4 layouts.

### M27 · Saved view — board
- **Header:** "Projects board", "Grouped by Status · swipe for more".
- **Kanban:** columns **280 wide** r18 (horizontal paging; the next column peeks at x=308). Column header has name plus a count chip. Cards 260×94 r14 (TypeMark 24, title, due, #tag). "+ Add" at the column foot.
- The layout switch is not shown here (it scrolls away, or the header is compact).
- **Interaction:** horizontal swipe between columns. Drag cards between columns is implied (not drawn).
- **Feature:** board layout with snap-scrolling columns.

### M28 · Saved view — calendar
- **Header:** "Due this month", "By due date · October 2026".
- **Month card** 343×300 r18: ‹ › month nav, weekday header, day cells 40×40 r20. Today is selected/bold. Up to three 4 px **dots** per day mark due items.
- **Agenda below:** "FRI 16 OCT · 2 DUE" plus rows (tap a day to filter the agenda).
- **Feature:** calendar layout = month grid plus a day agenda list (no week/time grid on mobile).

### M29 · Saved view — gallery
- **Header:** "Recipes", "Gallery · 24 objects with covers".
- **2-column grid:** cards 167×152 r16 (gap 9/10). Cover 167×92, TypeMark 24 overlay at the top-left, title 14/700, meta 12/400.
- **Error state card:** "Cover failed to load — Shows a plain card" (`image` placeholder).
- **Feature:** gallery layout with cover images and a graceful fallback.

### M30 · Review (resurfacing)
- **Purpose:** pushed page ("‹ Home"), no tab bar.
- **Header:** title "Daily review", "2 of 5 · about 3 minutes left", progress bar.
- **Review card** 343×330 r22:
  - TypeMark, eyebrow "INSIGHT · LEARNING · SAVED 3 MONTHS AGO", title 24/800, excerpt
  - "Linked to 4 notes · last opened 41 days ago"
  - "Open" / "Got it" (150×48)
- **Below the card:** "Remind me later" / "Skip" (165×50).
- **Flashcards mode** card with a switch ("Quiz yourself on key points instead").
- **Feature:** spaced-repetition resurfacing queue with snooze/skip and a flashcard mode. Swipe-card gestures would suit this but are not drawn.

### M31 · Graph — explore
- **Purpose:** pushed from the object ("‹ Phase 1 search"). Header action "2 hops" (depth toggle).
- **Layout:** title "Connections" 30/800. **Graph canvas** 375×430, full bleed. Centre node "This note" 26, 1-hop nodes 14, 2-hop nodes 10, labels 12/600. 1-hop edges are accent, others neutral.
- **Selected node card** 343×108 r18: TypeMark, title, "Linked from 3 · 1 hop away", buttons "Open" / "Center here" (152×38).
- **Hint:** "Pinch to zoom · tap a dot to see it".
- **Feature:** local graph with hop depth, pinch-zoom/pan, select node → preview card, recentre.

### M32 · Prompts
- **Purpose:** "‹ You", "+ New". Keeps the tab bar and capture bar.
- **Layout:** title, plus "6 prompts · reusable AI instructions". Search field 343×44 r12 ("Search prompts").
- **Prompt cards** 343×94 r16: icon tile 32 (`message-square-text`), name 15/700, description, usage stats "Ran 12 times · last today", action **"Use on…"** (pick a target object).
- **Feature:** saved prompt library, usage stats, run on a chosen object (feeds M21).

### M33 · Trash
- **Purpose:** "‹ You", header action **"Select"** (multi-select mode). No tab bar.
- **Layout:** title, plus "12 objects · deleted for good after 30 days".
- **Rows** 359×68: title, "Deleted 27 Sep · gone in 3 days", trailing **"Restore"** text button.
- **Pagination:** "Showing 4 of 12 · Load more" (no infinite scroll).
- **"Empty trash…"** button opens an **inline confirm card** 343×186 r22: "Delete 12 objects for good?", explanation, Cancel / Delete for good.
- **Feature:** trash with retention countdown, restore, bulk select, permanent delete confirmation.

### M34 · Domains & tags
- **Purpose:** "‹ You", "+ New".
- **Segmented control:** "Domains · 6" | "Tags · 48".
- **Domain list card** 343×290: colour tile 24 r7 with `hash`, name 16/600, count "84 objects", `ellipsis` menu per row.
- **Inline rename field** ("Rename 'Work'") with a **validation error** "'Engineering' already exists. Names ignore capital letters."
- **Inline delete confirm card:** "Delete 'Health'? 23 objects will have no domain…", Delete domain / Cancel.
- **Feature:** domain and tag management (colour, rename with case-insensitive uniqueness, delete with impact count).

### M35 · Shared with me
- **Purpose:** "‹ You". Keeps the tab bar and capture bar.
- **Layout:** title, plus "3 objects · from 2 people".
- **Incoming share card** 343×124 r18: avatar 36, "Kofi Mensah shared a note", "'Q4 pricing proposal' · Can edit", Decline / Accept.
- **SHARED WITH YOU:** rows with a role chip (Viewer / Editor, 24 tall).
- **Footnote:** "Shared objects aren't used by Ask or AI suggestions."
- **Feature:** incoming share acceptance and a shared-objects list with role badges.

### M36 · Object types & properties
- **Purpose:** "‹ You", "Done". Title is the type name "Recipe", with "Object type · 24 objects".
- **Type identity card:** mark 44 r12 ("R") plus "Icon and colour — Pick from icon set + palette ›".
- **PROPERTIES · DRAG TO REORDER card:** rows with a **drag handle "⋮⋮"**, name 15/600, type 12/400 (Text, Number, Number · minutes, Select · 4 options, Checkbox, URL), `chevron-right` (edit).
- **"+ Add property"** button.
- **Select options editor card:** option chips (Starter, Main, Dessert, "Snack, sweet") plus "+ Add".
- **Feature:** custom object types with a typed property schema, reorder by drag, select options editor.
- **Note:** it lives under You, but no entry row exists on M11.

### M37 · Settings — profile
- **Layout:** "‹ You". Avatar 64 plus "Change photo". Fields Name, Email ("Changing it sends a confirmation link.").
- **TIME & SECURITY group:** Timezone (Africa/Accra ›), Change password (`lock`), Signed-in devices (`shield`, "2" ›).
- **Danger group:** "Delete account…", plus the note "Deleting removes all your objects after 30 days. You can export first."
- **Feature:** profile, timezone, password, session/device management, account deletion.

### M38 · Settings — AI & usage
- **TODAY'S USAGE card:** per-provider meters (label, "14 of 20 runs", 6 px track) — Claude (app key), DeepSeek (app key), "Your Claude key · no app limit". Resets at midnight in the user's timezone.
- **YOUR API KEYS group:** rows 64 — Claude ("Key saved · Replace", model value "Opus"), DeepSeek ("No key · uses the app's key").
- **DEFAULTS & PRIVACY group:** Default provider (Claude ›), "Exclude new notes from AI" switch, "Who processes my data" (Anthropic ›).
- **Footnote:** "Keys are write-only…".
- **Feature:** server AI quotas with hard caps, BYO keys (write-only), provider default, AI exclusion.

### M39 · Settings — appearance
- **THEME:** 3 preview cards 108×150 r16 (mini UI preview 88×84, radio 20, label): Light / Dark / System (half-split preview). Note: "System follows your device…".
- **DENSITY group:** Comfortable (✓) / Compact, each with a description.
- **MOTION:** "Reduce motion" switch ("Follows your device setting").
- **Feature:** theme, density, reduced-motion preferences.

### M40 · Settings — notifications & capture
- **REMINDERS group** (rows 64 with switches 44×24):
  - Push on this device
  - Email digest (Daily at 07:30)
  - Daily review card (5 notes on Home)
- **Permission pre-prompt card** (`bell`): "Allow notifications? So reminders reach you when PKS is closed. Your phone will ask next." with Not now / Allow (soft-ask before the OS prompt).
- **CAPTURE group:**
  - Email to inbox (address "ana.7k2x@in.pks.app · Copy")
  - **Share from other apps** ("Install PKS to appear in Share" → PWA install + Web Share Target)
  - Web clipper ("Add the bookmarklet")
- **Feature:** Web Push, digest, capture channels (email-in, share target, bookmarklet).

### M41 · Import wizard
- **Layout:** "‹ You". Title "Import", "Step 3 of 4 · Preview".
- **Stepper:** 4 bars 78×4 with labels Source · Upload · Preview (current, 800) · Import.
- **Source card:** `archive`, "Obsidian vault", "my-vault.zip · 18.4 MB of 200 MB".
- **WHAT WILL HAPPEN summary:** big numbers 18/800 — 1,024 notes, 3,412 links, 38 attachments, 6 duplicates skipped.
- **Warnings card:** "12 links point to notes that aren't in the zip — They'll become plain text. See list".
- **Buttons:** "Import 1,024 notes" (primary) and "Back".
- **Feature:** multi-step import (Obsidian zip) with dry-run preview and warnings.

### M42 · Settings — integrations (webhooks)
- **Layout:** "‹ You", "+ Add". Title "Webhooks", "2 of 5 webhooks" (limit).
- **Webhook cards** 343×106 r16: URL 15/700, event description, last delivery status, status chip (Active / Failing).
- **DELIVERY LOG card:** status chips 500/200, event, time and retry count.
- **Buttons:** "Send test" / "Edit webhook". Footnote: "The secret was shown once…".
- **Feature:** outgoing webhooks with delivery log and retries.

### M43 · Settings — activity log
- **Layout:** "‹ You". Title "Activity", "Times shown in Africa/Accra".
- **Filter chips:** All · Trash · Shares · Links · Tags.
- **TODAY / YESTERDAY entries** 343×52: round icon 32, sentence 14/500, time 13/400 right-aligned.
- **Feature:** audit/activity feed with category filter.

### M44 · Settings — connected apps (MCP)
- **Layout:** "‹ You". Title "Connected apps", "AI tools that can read your library".
- **App cards** 343×112 r16: avatar 40, name, scope "Read objects and search · since 2 Oct", "Last used 1 h ago", "Revoke access".
- **CONSENT SCREEN PREVIEW card** 343×296 r20:
  - "Claude wants to connect to Ana's PKS library"
  - capability list ✓ read objects/tags/links, ✓ search, ✗ not change/delete
  - "Exclude from AI" note
  - Cancel / Allow
- **Feature:** MCP/OAuth connected-app management and a consent screen.

### M45 · App states: offline, errors, empty, toasts (specimen board)
- **Offline banner:** full-width 375×40 directly under the status bar (y=50), `cloud-off`, "You're offline. Showing saved data." (warning tone).
- **Skeleton rows:** 40-px square plus two bars (12 / 10 px tall, r6/r5).
- **Inline error card** 343×104 r16: `wifi-off`, title, body, "Retry" button 90×32.
- **Empty state card** 343×140: icon circle 52, "Inbox zero", "Everything is sorted. Nice."
- **Toasts** 343×52 r14, stacked at the bottom with 8 px gaps:
  - **Undo** — `trash-2` "Moved to Trash" · "Undo"
  - **Error** — `x` "Couldn't save. Retrying…" plus dismiss `x`
  - **Update bar** — `rotate-ccw` "New version available" · "Reload" (service-worker update)
- **Feature:** a global state kit (offline, skeleton, inline error, empty, toast with undo, SW update prompt).

### M46 · Object — comments & co-editing
- **Behind the scrim (object page, meeting-notes type):**
  - **presence avatars** in the header ("KM EB + you")
  - a **comment highlight** on text ("Agreed scope")
  - a **live cursor** with name flag "Kofi"
- **Comments sheet:** medium (top 330, 482 h). "Comments · 2 open" plus "Resolved" toggle.
- **Thread card** 343×206 r16: anchor "On 'Agreed scope'", messages (avatar 28, "name · age" 13/700, body 14/400 with @mention), actions Reply · Resolve.
- **Comment input** 343×50 r14 ("Add a comment… type @ to mention") with send button 36 r18 (`arrow-up`).
- **Chip:** "Phase 6 · team mode".
- **Feature:** realtime co-editing presence, cursors, anchored comment threads, mentions, resolve. Later phase.

### M47 · Canvas / whiteboard
- **Top bar:** "‹ Home", More 44. Title "Q4 planning board" 24/800, "Canvas · pinch to zoom".
- **Canvas** 375×520 with a 48-px dot grid (2 px dots).
- **Content:**
  - sticky notes 140×110 r6 with shadow (yellow/pink/green)
  - an **embedded object card** 160×96 r12 (TypeMark, title, "Linked object · opens on tap")
- **Canvas toolbar:** floating pill 300×58 r29 at y=704. 5 tools 44×44 r22: `square` (shape/sticky, active), `message-square-text` (text/comment), `link` (embed object), `image`, `plus` (more). No tab bar.
- **Feature:** whiteboard object type: pan/pinch-zoom, stickies, embedded objects, media.

### M48 · Home — bulk select
- **Selection header:** "3 selected" 17/800 plus "Cancel". "Recent" 24/800.
- **Rows:** 359×68 r14. A **trailing checkbox** 18 r5 (checked = accent with ✓). Selected rows get an accent-tinted row background.
- **Bulk action bar** 343×72 r20 at y=636 (replaces the capture bar; the tab bar stays). 5 actions 66×60 r14, icon 20 plus label 12/600:
  - Tag (`hash`)
  - Domain (`at-sign`)
  - Status (`square-check`)
  - Export (`share`)
  - **Trash** (`trash-2`, danger)
- **Entry:** long-press a row, or "Select" (as in M33) — inferred.
- **Feature:** multi-select with bulk tag/domain/status/export/trash. Mobile version of desktop shift/cmd-click selection.

---

## 3. Navigation map (mobile)
- **Tab roots:** Home (M02/M15), Inbox (M07), Today (M10), Ask (M09).
- **Global floating search:** M03 / M16 / M17.
- **From the Home avatar → You (M11):**
  - library: Domains & tags M34, Shared M35, Prompts M32, Snippets M25, Trash M33
  - settings: Appearance M39, AI M38, Notifications M40, Import M41
  - also: Profile M37, Types M36, Webhooks M42, Activity M43, Connected apps M44 (need hub rows)
- **From the Home cards/rows:** Today, Inbox, Review M30, object M04, saved views M26–M29 (back "‹ Home"), canvas M47.
- **Object page M04:**
  - toolbar → sheets M05 (links), M19 (details), M22 (share), M21/M09 (AI)
  - More → M20 history, M24 files & export, M46 comments
  - inline M23 conflict
  - Connections "Graph" → M31
- **Auth:** M01 ↔ M12 → M13. M01 → M14.
- **Capture:** capture bar (any tab root) → M06 sheet → Save → Inbox. Inbox → Sort all → M08 sheet → Done · next.
- **Notifications M18:** pushed ("‹ Home"). Entry point not drawn.

## 4. Desktop → mobile concept mapping
- Left sidebar nav → **4-tab floating tab bar** + floating **search button** + **avatar → You hub**.
- Sidebar library sections (domains, tags, shared, prompts, snippets, trash) and the settings nav → **You (M11) inset-grouped list** → pushed pages with "‹ You".
- ⌘K command palette → **full-screen palette** with Cancel and keyboard (M16/M17). Same prefix grammar (> # @).
- Object right side panel (details / backlinks / AI / share / history / files / comments) → **bottom sheets** launched from the **floating toolbar** (Links, Ask AI, Share, Details) and the **More (…)** button.
- Global quick-capture modal/shortcut → **persistent capture bar** above the tabs → capture sheet with a keyboard accessory.
- Row hover actions / context menu → **swipe actions** (Inbox: Archive / Trash) and the `ellipsis` row menu.
- Multi-select (checkbox / shift-click) and bulk toolbar → **selection mode** (header "N selected / Cancel", trailing checkboxes, bulk action bar in place of the capture bar).
- Saved view layout switcher → **segmented 4-way switch**. Board → horizontally paged 280-px columns. Calendar → month grid plus agenda. Gallery → 2-column grid.
- Modal dialogs (confirm delete) → **inline confirm cards** (M33, M34), or an action sheet.
- Desktop toasts → bottom toasts 343×52 above the home indicator (M45).

## 5. Mobile-only patterns (not on desktop)
- Floating **pill tab bar** (274×62) with an active-pill highlight and count badge, plus a **detached circular search button**.
- Persistent **capture bar** with **mic** and **camera** quick actions (voice and photo capture).
- **Keyboard accessory toolbar** (# @ 📎 🖼 🎙 + "Lands in Inbox") pinned above the on-screen keyboard.
- **Bottom sheets** with grabber, scrim and two detents (~60% / ~85–90%). Drag to dismiss.
- **Floating object toolbar** (Links N / Ask AI / Share / Details) in place of the side panel.
- **Swipe-to-reveal row actions** (Archive / Trash).
- **Selection mode** with a bulk action bar replacing the capture bar.
- **Scroll fade** gradient under the floating bottom chrome.
- **Back pill with parent name** (stack navigation), and the large-title page header.
- **Avatar-as-entry** to the account and library hub (no sidebar).
- **Horizontally scrolling chip rows** (filters, object property chips) that overflow the edge.
- **Week strip** day picker on Today. **Snap-paged Kanban columns** with a peek.
- **Touch gestures:** pinch-zoom and pan on Graph (M31) and Canvas (M47); tap a node → bottom preview card; drag handles (⋮⋮) to reorder properties (M36).
- **Notification permission soft-ask** card, and "Install PKS to appear in Share" (PWA install + Web Share Target).
- **Full-width offline banner** under the status bar, and the SW **"New version available · Reload"** bar.
- **Safe-area handling:** status bar 50, bottom 30 under the floating bars, home indicator.

## 6. Gaps / open questions for the plan
- M03 Search and M16 Command palette overlap. Pick one target for the search button (or merge: palette sections plus facet chips).
- The You hub (M11) lacks rows for Profile M37, Object types M36, Webhooks M42, Activity M43, Connected apps M44 (all use "‹ You"). The avatar header could link to Profile.
- No entry point is drawn for Notifications (M18), the More (…) menu contents, or the swipe-right action on Inbox rows.
- Library pages are inconsistent. Snippets, Prompts and Shared keep the tab bar and capture bar (Home active). Trash, Domains, Types and Settings hide them. Decide on a rule (probably: hide on settings and destructive-management pages).
- Bulk-select entry (long-press vs a "Select" action) is not specified for Home. Trash shows a "Select" text action.
- Sheet detents are not explicit. Infer from the heights in §1.6.
- Hotspots exist only on dark boards. Prototype links: capture→M06, M06 save→M07, M07 sort→M08, M08 done→M04, M04 links→M05, M04 Ask AI→M09, M05 add→M04, back→M02, Ask Home tab→M02.
