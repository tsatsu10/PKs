# PKS Penpot export: desktop inventory (structure and behaviour)

Source: Penpot file `57949053-…`, pages "Screens · desktop · dark" (44 boards), "Components" (50 boards), with a spot-check of "Screens · desktop · light".
Method: every dark board PNG viewed, and the shape JSON for all three pages dumped (names, geometry, layout, text). Colours are left out because tokens already cover them.
Units: px at a 1440×900 desktop frame. Text is given as `size/weight`. `r` = corner radius, `pad` = top/right/bottom/left.

## 0. Global findings (read first)

- **Light theme**: I compared all 44 light boards to the dark ones shape by shape. Geometry and text are identical. The only differences are that the prototype hotspots are missing on the light page and the graph edge paths have other offsets. The four I viewed (L02, L03, L12, L38) look the same as dark apart from colour. **There are no layout differences.**
- **Prototype hotspots** (the intended navigation): Capture button → 06 Quick capture. Object page "Ask AI" → 08 Ask. A `[[` suggestion → 03b Link added. "Save to Inbox" → 07 Inbox triage. Inbox "Done · next" / "Open" → 03 Object page. Sidebar Home → 02 Home.
- **Icons**: the library ships 48 Lucide icons (archive, arrow-down-up, arrow-up, at-sign, bell, calendar, calendar-days, camera, check, chevron-down/left/right, cloud-off, code, ellipsis, file-text, hash, house, image, inbox, info, link, lock, log-out, message-square-text, mic, paperclip, pin, plus, rotate-ccw, search, search-x, settings, share, shield, sliders-horizontal, smile, sparkles, square, square-check, sun-moon, trash-2, user, users, wifi-off, x). The screen boards still use Unicode glyphs as stand-ins (⌂ ⌕ ▣ ◷ ✦ ≡ ▥ ◫ # ◆ ⇆ ⌫ ⚙ 🔔 📌 ⇄). Treat those glyphs as placeholders for the Lucide icons.
- **Object types (TypeMark)**: 13 built-in types, each with a glyph. Note N, Document D, Meeting notes M, Research paper R, SOP S, Person P, Insight I, Decision D, Bookmark B, Daily ◷, Snippet `</>`, Quote ", Report R. Each type has its own colour. Screen 24 says "23 types", so user-defined types exist.
- **Spec references in the file**: "§5.4" (command palette states) and "§7 additions" (Components part 2).
- **Explicit phase labels**:
  - 40 Comments & live co-editing: Phase 6.
  - 41 Canvas / whiteboard: Phase 6.
  - 37 incoming-share Accept/Decline row: frame named "Incoming share (Phase 6 accept)".
  - 29: "Nesting (Engineering › Search) is planned for Phase 5". The domain list nevertheless shows nested rows.
  - 15: "Public link … Coming later".
  - 08 and 25 mention "Pro plan before Phase 4" (content only).
- **Inconsistencies to resolve during migration**:
  - Settings sub-nav on 04 has 10 items (no "Object types", no "Connected apps"). Screens 29–35 have 12.
  - The palette is 640 wide on 05 but 440 wide on 05b, which says "Same panel and sizes on desktop".
  - Breadcrumbs: the component uses "›" with the current item at 14/700. The top bar in every screen uses " / " at 14/400.
  - Filter controls: the Filter bar component has 32h r16 13/600 pills. Screens use Chip rows (27h r15 12/600).
  - Table: the component has 48h rows and UPPERCASE 11/800 headers. Screen 21 has 44h rows and sentence-case 12/700 headers.
  - ConfirmDialog is 420 wide in the component and 480 in screen 28.
  - Toasts are centred on the viewport (x 520–920) in 03b and 06, but on the content area (x 644–1044) in 28.
  - Input: 44h r10 15/400 in the library. Sign-in uses 48h r12 16/400.
  - Status badge "Soon" (Home Due list) is not a Badge variant.
  - Snippets (20) and Object types (24) are not in the sidebar. Snippets' breadcrumb is "Library / Snippets". Object types is reached via Settings, and its page has no Settings sub-nav.

---

## 1. App shell

Source: 02 Home, "App frame (example)" (1440×900), component "Nav item". "App / Sidebar" and "App / Top bar" are library components.

### Frame
- Sidebar 248 wide, full height, 1px right divider.
- Top bar starts at x=248: 1192×64, 1px bottom divider.
- Main area: 1192×836 at (248,64). It scrolls under a fixed top bar.

### Sidebar (248w; inner content x 12–236)
- **Logo**: 32×32 r10 gradient tile with "P" 16/800, plus "PKS" 16/700. Tile at (20,22).
- **Capture button**: 216×40 r10 at (16,76), primary gradient.
  - Label "+  Capture" 14/600 left-aligned (pad-left 16).
  - Shortcut text "Ctrl ⇧ Q" 11/600 right-aligned.
  - Opens 06 Quick capture.
- **Nav item**: 224×36 r8 at x=12, row pitch 38 (2px gap). pad 9/14, gap 12.
  - Icon 15/600 (≈16 icon box). Label 14/500.
  - Right slot holds either a shortcut hint 11/600 or a count badge.
  - **Active**: label 14/600, tinted background, and a 3×20 r2 accent indicator bar flush left at x=12, vertically centred.
  - **States** (component): Default · Active · With count.
  - **Count badge**: 18–20h, pad 2/8, r10, 11/700, min-width 21–28.
- **Primary group** (no heading), y 136–324:
  - Home ⌂ (house)
  - Search ⌕, hint "Ctrl K"
  - Inbox ▣, count badge "7"
  - Today ◷
  - Ask ✦ (sparkles), hint "Ctrl J"
- **PINNED VIEWS**: section label 11/700 uppercase, letter-spaced, at x=26, y=344 (20px above its first item). Items are user-pinned saved views, each with a layout icon:
  - Reading list ≡ (gallery view, 42)
  - Projects board ▥ (table/board, 21/22)
  - Due this week ◫ (calendar, 23)
- **LIBRARY**: label at y=500. Items:
  - Domains & tags #
  - Prompts ◆
  - Shared with me ⇆, count badge "1"
  - Trash ⌫
  - Settings ⚙ (Settings sits inside LIBRARY, last)
- **User footer**:
  - 216×1 divider at y=836.
  - Avatar 32 circle with initials 12/700.
  - Name 13/600 and email 12/400, stacked at x=62 (y 852/870).
  - The footer is display only; no menu is shown, but the "log-out" icon exists in the library.

### Top bar (1192×64, content vertically centred)
- **Breadcrumb** at (280,22): 14/400, segments joined by " / ". Examples:
  - "Home"
  - "Engineering / Phase 1 search: ranking design" (domain / object)
  - "Settings / AI"
  - "Views / Projects board"
  - "Library / Prompts"
  - "Today / Tue 13 Oct 2026"
  - "Phase 1 search: ranking design / Graph"
  - "Settings / Data & import / Import"
- **Search / command trigger**: 340×36 r10, 1px stroke, at x=948 (right-aligned group).
  - Text "⌕  Search or run a command…" 14/400, pad-left 12.
  - Kbd "Ctrl K" 50×22 r6 11/600 at the right edge.
  - Opens 05 Command palette.
- **Notifications**: 36×36 r10 stroked icon button (bell) at x=1308. 8px unread dot at its top-right. Opens the 36 panel.
- **Help**: 36×36 r10 "?" 15/700 at x=1356. Pairs with the "?" shortcut that opens 39 Keyboard shortcuts.
- Gaps: 12 between controls, 48 right padding (1392 → 1440).

### Content widths and padding
- Page gutter: content x 280 → 1408, so **32px left/right inside Main**; usable width **1128**.
- Page header: title 28/700 at y=92 (28 below the top bar). Subtitle 14/400 at y=134. Content starts at y≈168–180.
  - Primary page action (e.g. "+ New prompt") is top-right: 40h, right edge 1408.
  - Saved-view headers use 26/700 at y=88, a "📌 Pinned" marker 12/600 next to the title, a subtitle at y=126, and a layout switcher top-right.
- Card radius 16; inner card padding 20; grid gap 16 (e.g. three 365-wide widgets).
- **Two-column split layouts** (left list + right detail, gap 16):
  - Inbox: 400 + 712.
  - Snippets: 380 + 732.
  - Object types: 300 + 812.
  - Search: 840 results + 264 right rail (gap 24).
  - Today: 760 editor + 344 side.
- **Settings layout**:
  - "Settings" 24/700 heading over a sub-nav 220 wide at x=280. Items 220×34 r8 14/500; active item 14/600 with tint and indicator.
  - Content column at x=536, width 872.
  - Section heading 24/700, description 14/400.
  - Section cards r16, inner pad 24 (x 560).
- **Object page**:
  - Editor column 792 (x 248–1040). Text measure is **680** at x=304, so 56 left padding.
  - Right side panel 400 (x 1040–1440): left divider, inner pad 24, inner width 352.
- **Full-bleed canvases** (26 Graph, 41 Canvas) take the whole 1192×836 Main area.

### Right-side panels / overlays (inventory)
- **Object side panel** (400w):
  - Action row at y=84, 36h buttons: Pin (icon), Share, ✦ Ask AI (primary), Export, ⋯.
  - Tabs: Connections · Properties · Files · History (13/600; active tab underlined).
  - Tab bodies are described in 03 / 17 / 18 / 13.
  - Alternative modes replace the tab body: "✦ Run a prompt" (14) and "Comments" (40, Phase 6).
- **Ask source preview**: 432w (x 1008–1440) with a ✕ close.
- **Notifications popover**: 420×620 r16, anchored under the bell at (980,60).
- **Export menu**: 220w dropdown anchored under the Export button.
- **Modal dialogs** (centred, dimmed backdrop):
  - Quick capture 600
  - Command palette 640 (05)
  - Share 560
  - Edit conflict 760
  - Keyboard shortcuts 940
  - Confirm delete 480
- **Bottom-centred floating elements**: Toast 400×48–52 at y≈820; Bulk action bar 520×52 r14 at y=824.

---

## 2. Component library (Components page)

Page notes: "Dark theme · Plus Jakarta Sans · 19 colours and 8 text styles in the library · place instances, don't copy". Part 2: "§7 additions: inputs, containers, feedback, data display, navigation · dark theme · all states shown as variants". Variant property names come from the library's components folder.

### Button: Kind × Size
- **Kinds**:
  - Primary: gradient fill.
  - Secondary: raised surface + 1px stroke.
  - Ghost: text only.
  - Danger: solid red.
- **Sizes**:
  - Medium: h39–40, pad 11/18, label 14/600.
  - Small: h30–32, pad 7/12, label 13/600.
- r10, gap 8, hug width, content centred.
- Screen usage:
  - Large/full-width variant on auth pages: 48h, 16/600, 440w.
  - Some dialog buttons are 42–44h; icon-only buttons are 36–40 square.
- Shortcut letters are appended inside labels ("Archive  E", "Got it   1").

### Chip: Style
- **Styles**:
  - Default: filled.
  - Selected: tinted + stroke, usually with ✕ ("Domain: Engineering ✕").
  - Outline: stroke only.
  - AI suggestion: "✦ #memory", accent/dashed look.
- Size: h27, pad 6/12, r14, gap 6, 12/600.
- Uses:
  - Meta chips on objects: status, domain, tags, due, alias, "+ Add".
  - Filters, layout tags, prompt categories.
- Text-only chip variant: pad 6/2, e.g. "Clear all", "+ Add objects", "Export CSV".
- In Inbox triage, AI-suggestion chips carry inline "✓ ✕" accept/reject.

### Badge: Type
- **Types**:
  - Status: Active, Draft, Archived, Overdue, Today.
  - Other: Shared, AI-written, Can edit.
- Size: h22, pad 4/10, r11, 11/700, hug width.
- Screens also use Status 66×22 fixed-width badges (Overdue / Today / **Soon**) and role badges "Can edit" / "Can view" (84×26 r13).

### Kbd
- h22, pad 4/8, r6, 1px stroke, 11/700 (e.g. "Ctrl", "Ctrl K").
- Single-key square variant: 22×22 r5 (menu), 24×24 (shortcuts dialog / triage key hints).
- Multi-key combos are rendered as separate Kbd boxes ("Ctrl" "⇧" "Q").

### Input: State
- **States**: Default · Placeholder · Focus (accent 2px ring) · Error (red stroke) · Disabled ("Read only", muted).
- Size: 280×44, pad 12/14, r10, 1px stroke, text 15/400, gap 8 (leading icon slot).
- Label above: 13/500 (forms) or 14/600 (component examples). Helper/error text below, 12/400.
- Auth variant: 48h r12 16/400, label 14/500.

### Nav item: State
- See §1. 224×36 r8, pad 9/14, gap 12.
- **States**: Default (14/500) · Active (14/600 + tint + left indicator) · With count (count pill 23×18 r10 11/700).

### TypeMark: Type × Size
- 13 types (see §0). Each is a coloured tile with a glyph 800-weight.
- **Sizes** (size → radius / glyph):
  - 24 → r6 / 9px
  - 32 → r9 / 12
  - 36 → r10 / 14
  - 40 → r11 / 16
- Where each size is used:
  - 24: palette, tables, cards, links.
  - 32: sample cards, type list.
  - 36: object rows, search results.
  - 40: object page header, review card.

### Avatar: Size
- 24 / 32 / 40, circle, initials 9 / 12 / 14 at weight 700.
- Colour varies per person (KM, EB, TA, AK).
- Presence stack: overlapping 24 avatars plus "2 editing" (40).

### Switch: State
- On / Off. Track 44×24 r12, knob 20 with 2px inset.
- Screens pair it with a text state label "On" / "Off" 12/600 to its left (04).
- Compact 40×22 r11 in Quick capture.

### Checkbox: State
- Checked / Unchecked. 18×18 r5, 1px stroke; tick "✓" 11/800 (Lucide check in tables).
- Table variant is 20×20.

### Toast: Type
- **Types**:
  - Success: ✓ icon, action "Undo".
  - Info: i icon, action "Open".
  - Error: ! icon, action "Dismiss".
- Size: 400×48, r12, pad 14/16, gap 12, 1px stroke.
- Contents: 16 round icon; message 14/500 (fills); action 14/600 right.
- Toasts can carry two actions ("Open   Undo").
- **Rule (38)**: "Error toasts stay until dismissed. Others close after 6 s and pause on hover."
- Position: bottom centre, y≈820.

### Banner: Type
- **Types**:
  - Offline: "⚠ You're offline. Showing saved data. (Your edits are kept on this device.)"
  - Back online: "✓ Back online. 2 changes saved."
  - Update: "A new version of PKS is ready." with a "Reload" action at the right.
  - AI limit: "✦ Daily AI limit reached (on the app key). Resets at midnight(, or add your own key)."
- Size: 560–640×44, r10, pad 12/14, gap 8, 1px stroke, 13/500 (13/400 in 38). Full content width.

### Save indicator: State
- Text only, 13/600, sits top-right of the editor (e.g. x=900, y=106).
- **States**:
  - Saved: "✓ Saved"
  - Saving: "Saving…"
  - Retrying: "Not saved: retrying (in 5 s)"
  - Offline: "Offline: saved on this device"
  - Read only: "View only" / "Can't save: you can only view this note"

### Object row: State
- **States**: Default · Selected (raised background).
- Size: 720×60 (fills the list), r10, pad 12, gap 14, row layout.
- Left to right:
  - TypeMark 36.
  - Text column (gap 2): Title 15/600, then Meta 12/400 "Type · Domain · #tag #tag".
  - Right cluster: optional 📌 Pinned (12/500), optional Shared badge, links "⇄ 5" 12/600, updated "2 min ago" 12/400.

### Card
- 360w, column layout, pad 18/20, gap 8, r16, 1px stroke.
- Title 16/700, Body 13/400. Note on the board: "Cards hold one idea or one list."

### App / Sidebar, App / Top bar
- See §1. Instances are placed on every app screen.

### IconButton: State
- **States**: Default · Hover · Focus (2px accent ring) · Disabled (muted).
- 40×40 r10, 20px Lucide icon.
- **Rule**: "always has a label + tooltip".
- Screens also use 36×36.

### Radio: State
- **States**: Selected · Unselected · Disabled.
- Circle 20 r10, stroke 1.5. Selected dot 8. Label 15/500, gap 10. Row 28h.
- **Rule**: "group inside a fieldset with a legend".

### Textarea: State
- **States**: Default · Focus (2px stroke) · Error.
- Label 14/600 above (gap 5).
- Field 320×100 r12, pad 12/14, 15/400.
- Helper 13/400 below: "Optional · 0 / 500" (character counter). Error text: "Too long: 512 of 500 characters."

### Accordion: State
- **States**: Collapsed · Expanded. 360w, r12.
- Header 52h: title 15/600, chevron-right (collapsed) or chevron-down (expanded) 16px at the right.
- Expanded: 1px divider, then body 14/400 rows (example "Advanced filters": "Has attachments · Shared · Created by me", "Include attachment text").

### Select: State
- **States**: Closed · Open.
- Label 14/600. Trigger 280×46 r12, pad 14, value 15/400, chevron-down 16; 2px stroke when open.
- Listbox: 6px below the trigger, r12, 1px stroke, pad 6.
- Options: 268×48 r8, 15/500; the selected option is 15/700 with a check icon at the right. Example: provider picker "Claude / DeepSeek / Your Claude key (Opus)".

### Combobox
- **Rule**: "type to search · arrows move · Enter commits · Create option".
- Label "Link to object" 14/600.
- Input 340×46 r12, 2px stroke (focused), search icon 20, caret.
- Listbox r12, 1px stroke, pad 6.
- Options 328×54 r8: title 15/600 + meta 12/400 ("Engineering · 3 days ago"). Highlighted option has a stroke.
- Last option: plus icon with "Create “tag ran” as a new note".

### Menu
- **Rule**: "with shortcuts, separator, danger item".
- 240w, r12, 1px stroke, pad 6.
- Items 228×36 r8: icon 18, label 14/500, Kbd 22×22 single letter at the right. Example items: Pin to Home **P**, Share… **S**, Export… **E**, Version history **H**.
- 1px separator, then danger item "Move to Trash" 40h 14/600.

### Tooltip
- 150×32 r8, label 13/700 + Kbd (20h, 11/700). Example: "Ask AI  Ctrl J".

### Tabs
- **Rule**: "active tab has underline + bold, not colour only".
- 44h row, 1px baseline.
- Tab labels 14/500, ≈105 each. Active tab 14/700 with a 3px r2 underline indicator inset under the label.
- Example: Connections / Properties / Files / History.

### Segmented control
- 40h r12, pad 4. Segments 32h r9, equal width; active segment raised, 14/700 vs 14/600.
- Example: "Domains · 6 | Tags · 48".
- Smaller screen variants (24–30h, 12/600): Recent/Pinned/Shared (02), Month/Week (23), 1 hop/2 hops (26), Unread 3/All (36), Resurface/Flashcards (25), the 6-way layout switcher (21).

### Tag input
- **Rule**: "inline create · names ignore capitals".
- Label "Tags" 14/600. Field 380×48 r12, 2px stroke (focused).
- Tags inside the field: pills 30h r15, 13/600, ✕ icon 14. Free text follows the pills.
- Suggestions list r12, 1px stroke: option rows 28h r6 13/600 ("#ranking · 12 objects"), then "+ Create tag “#rank”".

### Date & time picker
- **Rule**: "timezone-aware".
- 300×350 r14, 1px stroke.
- Header: "‹ October 2026 ›" 14/700.
- Weekday row Mon-first, 11/700.
- Day cells 32×30 r8 13/500, 40px column pitch:
  - Today: 1px stroke + 800 weight.
  - Selected: filled + 800.
- Divider, then a Time field 120×36 r8 "17:00" 14/600 and a timezone label "Africa/Accra (GMT+0)" 12/400.
- Compact inline variant 256×250 in 17 Properties.

### Dialog
- **Rule**: "Esc closes · focus trapped · backdrop click never discards work".
- 480w, r16, 1px stroke, pad 24.
- Title 18/800 with ✕ 20 at the right. Body 14/400.
- Field label 13/600, input 40h r10.
- Footer buttons right-aligned, 40h r10: Cancel (secondary) and primary ("Save note").
- Example: "Save as a new linked note?".

### ConfirmDialog
- **Rule**: "only for irreversible actions".
- 420×200 r16.
- Icon 36 circle (trash) at the left. Title 17/800. Body 14/400 ("This can’t be undone. Attachments and version history are deleted too.").
- Buttons: Cancel (secondary) and danger ("Delete for good").

### Popover
- 280×150 r12, 1px stroke, pad 16.
- Title "Why this matched" 14/700.
- Key/value rows 30px pitch: key 13/400, value 13/600 at x+128. Rows: Title match "exact" · Text match "“ranking” ×4" · Matched by meaning "AI · 0.82".

### Progress bar: Value
- **Values**: 25 · 64 · 100 · Indeterminate.
- 280w. Label 13/600 with percentage 13/400 at the right. Track 6h r3, 10px below the label.
- Indeterminate: label "Importing…", partial fill offset (animated).

### Spinner
- 24px ring, stroke 3, with an arc. **Rule**: "rare: prefer skeletons".

### Skeleton: Kind
- **Kinds** ("matches each list/card layout"):
  - Row: 40 square r10 + bars 220×12 and 130×10.
  - Card: 240×150 r16 with 80h cover + 2 bars.
  - Text: 3 bars 14h r7 at widths 300/280/190.
- **Rule (38)**: "Skeletons match the real layout; old results stay visible while new ones load."

### EmptyState
- **Rule**: "icon · one sentence · one action".
- 360w, centred column.
- Icon in a 52 circle (24 icon). Title 16/700. Sentence 14/400. One secondary button 40h ("Clear filters").
- 38 variant: "No prompts yet / Save an instruction you use often. / + New prompt".

### Inline error: Kind
- **Rule**: "QueryError · next to what failed, with Retry".
- 360×96 r14, 1px stroke, pad 16. Icon 20, title 15/700, body 13/400, action link 13/800.
- **Kinds**:
  - Offline: wifi-off; "You’re offline / Showing what’s saved on this device." → Retry.
  - Permission: lock; "You don’t have access / Ask the owner to share it with you." → Go back.
  - Server: x; "Something went wrong on our side / Try again in a moment." → Retry.
  - Conflict: rotate-ccw; "Changed somewhere else / Reload to see the latest version." → Reload.
- 38 variant "QueryError" card 320×140: "Couldn't load backlinks / Check your connection and try again." with a "↻ Retry" button.

### Breadcrumbs
- 24h row, gap 8. Segments 14/500, separator "›" 14/500, current segment 14/700.
- Example: Home › Engineering › Phase 1 search: ranking design. (The top bar uses " / " instead; see §0.)

### Pagination
- **Rule**: "for lists over 1,000 items".
- Range text "1–50 of 1,284" 13/400.
- Page buttons 34×34 r8 13/700, 4px gap, 1px stroke. Current page filled. Order: ‹ 1 2 3 … 26 ›.
- Shorter lists use "Showing 6 of 12 · Load more" (28).

### Citation chip: State
- **Rule**: "opens the object at the exact passage".
- **States**: Default · Hover · Focus (2px stroke).
- 170×26 r13: number in a 20 circle (11/800) + title 12/600.
- In 08 Ask, answer text uses inline "[1]" markers and a numbered SOURCES list (rows 600×42 r10; number box 22 r6 12/700; title 13/600; type at the right 12/400).

### Search result snippet ("Search result")
- **Rule**: "highlighted matches · why it matched".
- 560×92 r14, pad 16. TypeMark 36.
- Title 16/700. Snippet 13/400 with highlighted matched terms. Meta 12/400 "Engineering · updated 2 h ago · title match".
- Optional "✦ by meaning" marker pill 22h r11 11/700 at the top-right.

### Diff view
- **Rule**: "− / + markers so colour isn’t the only cue".
- 480w r14.
- Header "Version 6 → current" 13/700.
- Lines 464×30 r6: marker column (· / − / +) 13/800, then text 13/400 at +22. Removed and added lines are tinted.

### Filter bar
- **Rule**: "filters apply instantly · removable chips".
- Row, gap 8. Pills 32h r16, pad 0/10/0/12, gap 6, 13/600.
  - Active filter: 1px stroke + ✕ 14 ("Type: Note", "Domain: Engineering").
  - Available filter: chevron-down 14 ("Tag", "Status", "Date").
- Trailing "Clear all" 13/700 text button.

### Table
- **Rule**: "virtualised · sortable · selectable · inline edit".
- 900w r14.
- Header 40h: UPPERCASE 11/800 labels; the sorted column shows an arrow "DUE ↓".
- Rows 48h with 1px dividers:
  - Checkbox 20 r5 at x+12, title at x+52 14/600, other cells 14/400.
  - Selected row: checked box (+ tint in screens).
  - Inline-edit cell: 130×32 r8, 2px stroke, value + chevron-down (status select). Date editor 124×36 in 21.

### Sheet (mobile; out of desktop scope)
- **Rule**: "mobile bottom sheet · grabber · title · close".
- 375w, r28 top corners. Grabber 36×5. Title 20/800 with a "Done" 16/700 action. Content slot r16.

### PWA icons
- 512, maskable 512 ("logo inside the 80% safe zone"), 192, Apple touch 180, favicon 32.
- "P" glyph 800 on a rounded tile (r ≈ 20%) with a small "spark" dot top-right.

### Library-only (mobile, not on this page)
- Mobile/Capture bar (Capture | Ask), Floating toolbar, Tab bar (Home/Inbox/Today/Ask), Status bar, Keyboard, Scrim, Scroll fade, Search button, Sheet grabber, Home indicator. Each has a Dark/Light variant.

---

## 3. Screens (dark desktop, 1440×900 unless noted)

### 01 · Sign in
- **Layout**: split 720 | 720.
  - Left brand panel (gradient glows):
    - Logo 40 r12 + "PKS" 20/700.
    - Hero 44/700, three lines: "Capture in 2 seconds. Find anything instantly. Ask it with sources."
    - Paragraph 17/400.
    - 3 feature cards 160×96 r14: Capture "Ctrl+Shift+Q from anywhere" · Link "[[ to connect ideas" · Ask "Answers with citations".
    - Footer "© PKS · Privacy · Terms".
  - Right: form 440w at x=880, y=170.
- **Form**:
  - "Welcome back" 30/700; "Sign in to your knowledge base." 15/400.
  - Email field (48h r12, focus ring).
  - Password field with a "Forgot password?" link right-aligned on the label row.
  - Checkbox "Keep me signed in on this device".
  - CAPTCHA box 440×64 r10: "✓ Verified — you're human · Cloudflare" (Turnstile).
  - Primary "Sign in" 440×48.
  - "New to PKS? Create an account".
- **Features**: Turnstile CAPTCHA on auth; "remember this device" session length.

### 02 · Home
- **Layout**: shell, Home active.
  - Header: "Good morning, Ana" 28/700 + "Tuesday, 13 October · 3 items due today".
  - Top-right compact "Getting started · 1 of 3" checklist 460×68 r14 (Capture ✓ · Link → · Ask), dismiss ✕.
  - Row of 3 widgets, 365×156 r16:
    - TODAY: date 20/700, 2 plan bullets, "Open daily note →".
    - INBOX: big count "7" 40/800, "captures to sort", "Oldest: … · 3 days", "Start triage →".
    - REVIEW · 2 OF 5: object title 15/600 with small buttons Got it (primary) / Later / Open (ghost).
  - "Recently viewed" card 744×520: 7 Object rows; segmented Recent / Pinned / Shared filter at the top-right.
  - Right column 368w:
    - "Due" card: rows of status badge (Overdue/Today/Soon) + title 13/500 + time/day 12/400.
    - "Recent activity" feed: dot, sentence 13/400, relative time 12/400.
- **Features**:
  - Pinned objects (📌) and shared objects (badge).
  - Link counts per object.
  - Due dates with relative status (Overdue/Today/Soon).
  - Spaced-repetition review queue.
  - Inbox count, onboarding checklist, cross-user activity feed ("Kofi edited…").

### 03 · Object page
- **Layout**: shell + editor column 792 + side panel 400. Breadcrumb "Domain / Title".
- **Editor**:
  - TypeMark 40 + Save indicator "✓ Saved" (top-right of the column).
  - Title 32/700. Summary/description 15/400.
  - Meta chip row (gap 8): "● Active" (status), "Engineering" (domain), "#search", "#postgres", "Due Fri 16 Oct", alias "aka search ranking", "+ Add".
  - Divider, then rich body: H2 20/700, body 16/400, bullet lists, inline object links (underlined accent).
  - Typing `[[tag ran` opens the **link menu** (420×176 r12) under the caret:
    - "LINK TO OBJECT" label.
    - Options 408×42 r8: TypeMark 24, title with matched substring highlighted, meta "Engineering · 3 days ago", ↵ hint on the active option.
    - Last option: "+ Create "tag ran…" as a new note".
- **Side panel**:
  - Action row: 📌 / Share / ✦ Ask AI / Export / ⋯.
  - Tabs (Connections active).
  - "Local graph · 1 hop" card 352×190 r14 with an expand ⤢ (leads to 26).
  - "Backlinks · 3": cards 352×82 r12 with title 13/600 and a context snippet 12/400 with the match highlighted; "+ 1 more".
  - "Unlinked mentions · 2": cards with a "Link" small button.
  - AI suggestion bar: "✦ Suggested link: "Hybrid search (RRF)"  Add · ✕".
- **Features**:
  - Wiki-links with create-on-link.
  - Backlinks with context; unlinked-mention detection.
  - AI link suggestions.
  - Aliases. Status/domain/tags/due as properties.
  - Autosave state. Local graph.

### 03b · Object page — link added
- Same as 03; the `[[…]]` has resolved to the inline link "Tag ranking experiments".
- Toast 400×52 at the bottom: "Linked to “Tag ranking experiments”  Undo" (800-weight action).
- **Features**: link creation is undoable via toast.

### 04 · Settings — AI (board 1440×960)
- **Layout**: Settings layout with the sub-nav. 10 items here (Profile, Appearance, Domains & tags, AI, Capture, Notifications, Integrations, Activity log, Data & import, Help); AI is active.
- **Sections** (cards 840w r16):
  - **Usage today**: "Resets at midnight (Africa/Accra)". Three meter rows: provider/model name 14/600 + subtitle 12/400, 440×8 r4 track, count 13/600.
    - Claude (app key) / Claude Sonnet 5 — "14 / 20 runs"
    - DeepSeek (app key) / deepseek-chat — "3 / 50 runs"
    - Your own Claude key / Claude Opus 5 · no app limit — "22 runs"
    - Warning notice 792×32 r8: "⚠ 6 Claude runs left on the app key today. Add your own key…"
  - **Your own API keys**: "Keys are stored encrypted and never shown again. Runs on your key use Claude Opus."
    - Key rows 792×60 r12. Anthropic row: "● Key saved · added 2 Oct" with Replace / Remove.
    - DeepSeek row: "Not set: …", inline input "Paste API key" 280×36 + "Save key".
  - **Defaults & privacy**: two switch rows with text state labels.
    - "Default provider: Claude" (On).
    - "Include objects shared with me in Ask" (Off; "Objects marked "Exclude from AI" are never sent.").
  - **Provider disclosure** (info box): text sent to Anthropic/DeepSeek; answers labelled AI-written and cited; "Learn more".
- **Features**:
  - Per-user daily AI quotas per provider; BYO API keys (encrypted, write-only).
  - Default provider; per-object "Exclude from AI" flag; shared objects opt-in for Ask.

### 05 · Command palette
- **Layout**: modal 640×560 r16 at (400,120) over a dimmed Home.
  - Query row: ⌕ 20, query 18/500, caret, Esc kbd.
  - Mode pills 104×26 r13: "> Commands", "# Tags", "@ Domains".
  - Grouped results with section labels 11/700:
    - OBJECTS · 3: rows 624×64 r10 with TypeMark 24, title 14/600 (match highlighted), snippet 12/400, domain right 12/400, ↵ hint on the active row. Rows without a snippet are 44h.
    - COMMANDS: ">" Rank by relevance (search page) "Ctrl ⇧ F", "+ New note" "Ctrl N".
    - TAGS: "#ranking — 14 objects".
  - Footer hints 12/400: "↑↓ move  ↵ open  Ctrl ↵ open in new tab  Tab add filter".
- **Features**: unified palette (objects + commands + tags + domains); prefix modes > # @; open in new tab; keyboard filters.

### 05b · Command palette — empty, no results, offline (annotation board)
- Header: "Companion to 05 … §5.4 … full-screen sheet on mobile". Three palettes, each 440w r16.
- **Common anatomy**:
  - Search field 58h, pad 18/20, gap 12, 18/400.
  - Divider, then results list (pad 6/8/10/8, gap 2; section labels 28h pad 10/12/4/12 11/700; rows 38–54h r10 pad 10/12 gap 12).
  - Divider, then footer 41h, pad 12/20/14/20, gap 16: "↑↓ move · ↵ open · Ctrl ↵ new tab · Esc close".
- **EMPTY QUERY** — "Recents + suggested actions":
  - RECENT: 3 objects with relative times.
  - SUGGESTED: New note (Ctrl N), Open Inbox ("7 to sort"), Open today's note, Ask your notes (Ctrl J).
  - TIPS: "Type > for commands, # for tags, @ for domains".
- **NO RESULTS** — "“Create” is the default action":
  - search-x icon, "No matches for “…”" 15/600, "Check the spelling, or try fewer words."
  - ACTIONS:
    - Create “…” ("New note, lands in Inbox", ↵) — default/highlighted.
    - Search attachment text too (Ctrl ⇧ F; "Opens the Search page with this query").
    - Ask your notes about this (Ctrl J).
- **OFFLINE** — "Cached objects only, and it says so":
  - Inline banner "You're offline. Searching 1,240 objects saved on this device."
  - "OBJECTS · 2 ON THIS DEVICE".
  - COMMANDS: Create “ranking” ("Saved on this device, syncs when back online"); Ask your notes disabled ("Needs a connection", cloud-off icon).
- **Features**: offline local cache plus outbox; create-from-query; recents tracking.

### 06 · Quick capture
- **Layout**: modal 600×470 r16 over Home.
  - Header: "Quick capture" 15/700 + "Lands in your Inbox" 13/400 + Esc kbd.
  - Large "Title (optional)" 22/700.
  - Free text 16/400 with inline-parsed tokens `#learning #pkm @Reading`.
  - Parsed chips row: tag chips + domain chip, with a note: "\"#pkm\" is a new tag — it will be created".
  - URL link-preview card 552×92 r12: thumbnail 68, title, "Saved as a bookmark · ncase.me/remember", description, ✕.
  - Attachment actions "📎 Attach  🖼 Image  🎙 Voice".
  - Footer: Switch "Capture another", hint "Ctrl ↵", primary "Save to Inbox".
- Toast after save: "✓ Captured to Inbox   Open  Undo".
- **Features**:
  - Global capture (Ctrl ⇧ Q); inline `#tag @domain` parsing with tag auto-create.
  - URL unfurl that auto-types the capture as Bookmark.
  - Attachments, image and voice capture.
  - Inbox status on new objects; "capture another" mode.

### 07 · Inbox triage
- **Layout**: Inbox active.
  - Header "Inbox" + "7 captures to sort · oldest 3 days".
  - Progress bar 280×6 top-right with "3 of 7 sorted".
  - Left: capture list 400×700 r16; rows 384×64 r10 (title 14/600, kind 12/400 "Bookmark · ncase.me", age 12/400 right); selected row tinted with a left indicator.
  - Right: triage panel 712×700 r16:
    - TypeMark 36, title 20/700, source line "ncase.me/remember · captured just now from the share sheet", body 15/400.
    - Property rows, each with a single-key Kbd 24 hint, label 14/600 and value chips:
      - T Type: Bookmark
      - D Domain: "✦ Reading ✓ ✕"
      - G Tags: #learning #pkm "✦ #memory ✓ ✕"
      - L Link to: two AI link suggestions
    - AI note: "✦ Suggestions come from AI. Nothing is applied until you accept it. Accept all (A)".
    - Link preview 664×132.
    - Action bar (44h buttons): "Done · next ↵" (primary), "Open", "Archive E", "Move to Trash #", plus hint "J / K next · previous".
- **Features**:
  - Inbox status / triage workflow (sorted count).
  - AI-suggested type/domain/tags/links, accepted per item or all.
  - Archive state. Capture source metadata (share sheet, email, bookmarklet).
  - Keyboard-first triage.

### 08 · Ask (cited answers)
- **Layout**: Ask active. Chat column 760 (content 648 at x=304) + source preview panel 432.
- **Chat**:
  - Toolbar: "Scope: All my objects ▾" select 220×34 r10; model info "✦ Claude Sonnet 5 · app key · 6 runs left today" 12/400; "New chat" link right.
  - User message: right-aligned bubble 448w r14 14/400.
  - Assistant: "✦ PKS AI" + Badge "AI-written". Answer 15/400 with inline citation markers [1] [2] [3].
  - "SOURCES" list: numbered rows (number, title, type).
  - Actions: "Save as insight" (primary small), Copy, Try again; 👍 👎 feedback.
  - Composer 648×92 r16 at the bottom: "Ask a follow-up…", note "Answers only use your notes. Objects marked "Exclude from AI" are skipped.", send button 36 r10 "↑".
- **Source preview**:
  - "SOURCE 1" label + ✕.
  - TypeMark 32 + title 17/700 + "Decision · Engineering · 2 Oct".
  - Object sections with the **cited passage highlighted** (left 3px marker).
  - "Open object →" button.
- **Features**:
  - RAG over the user's objects with passage-level citations.
  - Scope selector (all / domain / shared).
  - Save answer as a new Insight object.
  - Quota display per run; answer feedback; conversation threads ("New chat").

### 09 · Create account
- Same split layout as 01. Form 440w:
  - "Create your account" 30/700, "Free to start. No credit card."
  - Name, Email ("We'll send a link to confirm it's you."), Password (44h r10).
  - 4-segment strength meter (104×4 each) + "Fair · add a number or symbol to make it stronger".
  - CAPTCHA **expired** state: "↻ Check expired. Click to verify again."
  - Primary "Create account" 48h. Terms/Privacy consent line. "Already have an account? Sign in".
- **Features**: open signup with Turnstile; password strength; email confirmation.

### 10 · Email confirmation & password reset
- Three 420×560 r20 cards side by side (flow states, not shell).
- **Check your inbox**:
  - 100 circle mail illustration.
  - "We sent a confirmation link to ana@example.com…".
  - Buttons: "Open Gmail" (primary, provider-aware) and "Resend link (in 42 s)" (cooldown).
  - "Wrong address? Change email". "Shares sent to this email will appear once you confirm."
- **Reset your password**:
  - Email field, CAPTCHA "Verified", "Send reset link".
  - Success notice: "If ana@example.com has an account, a link is on its way. It works for 1 hour." (non-enumerating).
  - "← Back to sign in".
- **Choose a new password**:
  - New password with "Strong" meter.
  - Confirm with error "Passwords don't match."
  - "Save and sign in" — "You'll be signed out on other devices."
- **Features**:
  - Pending shares tied to unconfirmed email.
  - Resend cooldown; reset links expire after 1 h.
  - Global sign-out on password change.

### 11 · Home — first run
- "Welcome to PKS, Ana" + "Three steps to your first connected note. Takes about 3 minutes."
- Empty-state hero card 744×340 r20:
  - ✦, "Capture your first thought" 26/700, sentence.
  - Primary "+ Capture something" (48h).
  - "or Import notes (Markdown, Obsidian)". Kbd hint "Ctrl ⇧ Q".
- Getting started card 368×340: progress bar, "0 of 3 done", step rows 336×64 r12 (numbered circle, title 15/600, subtitle 13/400; current step highlighted), "Hide checklist".
- "Getting Started" sample domain 1128×332 with a "Sample" chip and "Four linked example notes to explore. Delete them any time.":
  - 4 cards 260×210 r14 (TypeMark 32, title 16/700, description, "⇄ 4 links"): How PKS works (Note), Why links beat folders (Insight), Weekly review (SOP), You (Person).
- **Features**: onboarding checklist state; seeded sample domain/objects (deletable); import entry point.

### 12 · Search
- Search active.
- **Query box**: 840×52 r12, focus ring, ⌕ 20, query 17/500, clear ✕.
- **Filter chip row**: "Type: Any ▾", "Domain: Engineering ✕", "Tag ▾", "Status ▾", "Updated: Last 30 days ✕", "Shared with me", "Clear all".
- **Meta row**: "24 results · 38 ms"; Switch "Include text inside files"; "Sort: Relevance ▾".
- **Results**: 840×100 r12 cards (Search result snippet pattern; first result hovered/raised).
  - Snippet from a file: "In benchmark-oct.pdf, page 3: "…"" + "📄 In file" chip.
  - Semantic result: "✦ Matched by meaning" chip.
  - Semantic loading row: "✦ Finding notes with similar meaning… results will appear below without moving the list", then 2 skeleton rows.
- **Right rail 264**:
  - "Saved searches" card: "+ Save this search" plus 4 saved queries.
  - "Tips" card: `"exact phrase"`, `-word to exclude`, prefix match, `# tag @ domain > command`.
- **Features**:
  - Hybrid keyword + semantic search (semantic streamed in after keyword).
  - Attachment full-text search (PDF page-level).
  - Saved searches; query operators.
  - Facet filters: type, domain, tag, status, updated, shared.

### 13 · Object — version history
- Object page with the History tab active.
- **Editor**: inline diff.
  - Banner 680×40 r10: "Comparing version 7 with current · Added · Removed".
  - Added text highlighted; removed line struck through.
- **Side panel**:
  - "Version history" + "Save version" small button.
  - Version rows 368×60 r10 with timeline dots: Current (You · just now); Version 7 (selected, "+2 lines −1"); Version 6 (Kofi Mensah · yesterday, "+14 lines"); Version 5 ("Restored from version 3"); Version 4 ("+40 lines").
  - Note: "Versions are combined while you type: at most one every 10 minutes."
  - Buttons: "Restore version 7" (primary) and "Copy text".
- **Features**: version snapshots (auto-coalesced ≤1 per 10 min plus manual save); author per version; diff stats; restore (restores are recorded).

### 14 · Object — AI panel (run prompt)
- The side panel switches to "✦ Run a prompt" with ✕.
- **Inputs**:
  - Prompt select "Summarize for a stakeholder ▾".
  - Context chips: "This note", "Use pgvector… ✕", "+ Add objects".
  - Model row "Claude Sonnet 5 · app key — 6 left today".
- **Output** card 352×300 r12: "AI-written" badge, "Streaming…", streamed text with caret.
- Warning notice: "⚠ The note was shortened to fit. The last 20% was not sent."
- **Actions**: "Append to note" (primary), "Save as new object", copy ⧉.
- "Stop" with the note "Discard asks first, because this run counts toward your limit."
- "RECENT RUNS: Summarize · today 09:40 · Key points · yesterday".
- **Features**:
  - Prompt library run against objects plus extra context objects.
  - Streaming; token-budget truncation notice.
  - Prompt-run history; append-or-save output; per-run quota.

### 15 · Share
- Modal 560×600 r16 over the object page (History tab state behind).
- Title: "Share "<title>"".
- Invite row: email input 380×44 + role select "Can edit ▾" 124×44 + full-width "Send invite".
- Success notice: "Invite sent… They get access once their email is confirmed."
- "People with access": avatar 36 + name 14/600 + email 12/400 + role ("Owner" / "Can edit ▾" / "Can view ▾") + ✕ remove.
- "Pending invites": row 512×44 "✉ tunde@mail.com · Can view · sent 2 days ago   Resend · Cancel".
- "Public link — Anyone with the link can read. Coming later." with a disabled switch.
- **Features**: per-object sharing with view/edit roles; invites to unregistered emails (pending); public links (future).

### 16 · Edit conflict
- Modal 760×560 r16 over the object page.
- Warning icon 40 r12. "This note changed somewhere else" 19/700. "Kofi Mensah saved a new version 2 minutes ago while you were editing. Nothing has been overwritten. Choose what to keep."
- Two version panes 348×320 r12 side by side: "Your version / This tab · not saved yet" vs "Their version / Kofi Mensah · 2 min ago".
- Buttons: "Keep mine" (primary), "Take theirs", "Save mine as a copy".
- Footnote: "Whichever you pick, the other stays in version history."
- **Features**: optimistic concurrency (version check on save); conflict resolution; fork-to-copy.

### 17 · Object — properties
- Properties tab. "Note properties".
- Label/value grid: label 13/400 at x=1064; value field 236×36 r8 at x=1180.
  - Status "● Active"
  - Domain "Engineering"
  - Due "Fri 16 Oct, 17:00" (focused; inline date picker 256×250 open, with "Time 17:00 · Africa/Accra (your timezone)")
  - Reminder "Fri 16 Oct, 09:00"
  - Source "docs/plans/roadmap.md" (link)
  - Key points "3 points · AI-suggested"
- "+ Add property"; "Empty properties stay hidden on plain notes."
- Switch "Exclude from AI — Never sent to Ask or prompts".
- **Features**: typed properties per object type; due + reminder datetimes (timezone); source link; AI-filled properties; per-object AI exclusion.

### 18 · Object — files & export
- Files tab.
- Dashed drop zone 352×96 r12: "Drop files or browse · PDF, DOCX, images, Markdown · up to 25 MB".
- File rows 352×56 r10: extension tile 36 (PDF/PNG/DOC/CSV 10/800), name 13/600, status 12/400, actions "↓ ✕".
  - "2.1 MB · searchable" (text extracted)
  - "Uploading… 64%" (inline progress bar)
  - Error row (red stroke): "Too large (40 MB). Max is 25 MB." + Dismiss
- Export menu open from the Export button: 220w, "Export as" — Markdown .md · HTML .html · PDF "Print" · Word .docx · JSON backup .json.
- **Features**: attachments with size limit; text extraction/indexing; per-object export in 5 formats.

### 19 · Today — daily note
- Today active. Breadcrumb "Today / Tue 13 Oct 2026".
- **Date strip** 1128×64 r14: ‹ ›, 10 day cells 96×48 r10 (weekday 11/600 + date 16/700). Dot marker = has a note; selected day outlined.
- **Daily editor** 760w:
  - TypeMark Daily, "Tuesday, 13 October" 30/700, "✓ Saved".
  - "Plan" checklist (☑/☐ tasks; one task links to an object with "→").
  - "Notes" with an @mention.
  - Placeholder "Type / for blocks, [[ to link, @ to mention".
- **Side card** 344w r16, sections (11/700 labels):
  - DUE TODAY (title + time)
  - CAPTURED TODAY
  - ON THIS DAY (card: "13 Oct 2025" + past note title)
  - EDITED TODAY
- **Features**: daily-note object type (one per date); checklists/tasks; slash block menu; @mentions of Person objects; "on this day" resurfacing; day-scoped queries.

### 20 · Snippets
- Breadcrumb "Library / Snippets" (no nav item active).
- Header "Snippets" + "42 snippets · code and text you reuse"; "+ New snippet" primary.
- Language filter chips: All, SQL, TypeScript, Shell, Markdown, Text.
- Left list 380w: rows 364×58 r10 (title 14/600, "SQL · 2 h ago").
- Right detail 732w:
  - TypeMark `</>` 36, title 20/700, "SQL · #postgres #rls · used in 3 notes", "⧉ Copy" button.
  - Code block 684×260 r12 (language label 11/700, monospace 14/400, syntax-highlighted).
  - "Notes".
  - "LINKED FROM" list of ⇄ links.
- **Features**: Snippet object type with language + code body; copy; usage count via backlinks.

### 21 · Saved view — table
- Pinned view "Projects board" active in the sidebar. Breadcrumb "Views / Projects board".
- Header 26/700 + "📌 Pinned" + "24 objects · updates live as you edit".
- Layout switcher 520×36 r10 (6 segments 82×28 r7): List · Table · Board · Calendar · Gallery · Timeline.
- View-controls chip row: "Filter: Domain is Engineering ✕", "Type is Note, Decision ✕", "+ Filter", "Sort: Due ↑", "Group: none", "Columns", "Save view".
- **Table** 1128×656 r14:
  - Header 40h, 12/700: Title · Type · Status · Due ↑ · Effort · Tags · Updated.
  - Rows 44h: checkbox, TypeMark 24 + title 14/600, type 13/400, status badge 76×22, due 13/400 ("—" if empty), effort S/M/L 13/700, tags 12/400, updated 12/400.
  - Row 3 selected and in inline date edit (cell editor 124×36).
- **Bulk action bar** 520×52 r14, floating bottom: "2 selected — Add tag · Set domain · Status · Export — Move to Trash".
- **Features**:
  - Saved views (filters, sort, group, columns, layout) and pinning to the sidebar.
  - Live updates; custom property columns (Effort).
  - Multi-select bulk edit; inline cell editing.
  - Timeline layout listed but not designed.

### 22 · Saved view — board
- Same header; Board active; "Group: Status"; "24 objects grouped by status · drag cards between columns".
- Columns 276×656 r14: header (status dot, name 14/700, count 13/400, "+" add). Columns shown: Draft 4 · Active 3 · Archived 2.
- Cards 256×98 r12: TypeMark 24 + type 11/400, title 14/600, meta "◷ Mon 19 Oct  #editor" 11/400.
- Drag state: lifted, rotated card ("Rate limits per user"); dashed drop placeholder "Drop to set status: Archived".
- "+ Add a status option" dashed column 264×48.
- **Features**: kanban grouped by a select property; drag-to-set-property; add a select option inline.

### 23 · Saved view — calendar
- Pinned "Due this week" active; breadcrumb "Views / Due dates"; title "Due dates"; "Everything with a due date · drag to reschedule".
- Calendar 1128×656 r14:
  - Header "‹ October 2026 ›" 16/700; Month/Week segmented.
  - Weekday header Mon–Sun; 5 week rows of 161×114 day cells. Outside-month days muted. Today = filled circle on the date number, with the cell tinted.
  - Event pills 149×24 r6 11/600, colour-coded by type, with a left accent bar.
- **Features**: calendar layout on a date property; drag to reschedule; month/week modes.
- Note: the sidebar label "Due this week" maps to a view titled "Due dates".

### 24 · Object types & properties
- Breadcrumb "Settings / Object types"; Settings active in the sidebar; no settings sub-nav (full-width page).
- Header "Object types" + "23 types · choose an icon, a colour and the properties each type shows"; "+ New type".
- Left type list 300w: rows 284×48 r10 (TypeMark 32 + name + "N props"). 12 types listed; Decision selected.
- Right editor 812w:
  - TypeMark 40 + "Decision" 22/700 + "41 objects use this type".
  - "Icon & colour" swatch picker (6 colours).
  - "Properties — Drag to reorder. Empty properties stay hidden on the object."
  - Property rows 764×52 r10: drag handle ⋮⋮, name 14/600, description 12/400, field-type select 120×28 ("Select ▾", "Date ▾", "Person ▾", "Relation ▾"), ✕. Rows:
    - Status (Proposed, Accepted, Rejected, Replaced)
    - Decided on
    - Owner (links to a person object)
    - Options considered (links to other objects)
    - Revisit by (creates a reminder)
  - Select options editor: coloured option chips + "Type an option, press Enter. Commas are fine." + "Default for new decisions: Proposed".
  - "+ Add property" with types: Text · Number · Date · Select · Multi-select · Checkbox · URL · Person · Relation.
- **Features**:
  - User-definable object types with icon/colour.
  - Property schema per type (9 field types, including relations and person).
  - Per-type select options with defaults; date properties that create reminders.

### 25 · Review (resurfacing)
- Home active; breadcrumb "Home / Review".
- "Daily review" + "2 of 5 · about 3 minutes left"; 5-segment progress at the top-right.
- Mode segmented: Resurface | Flashcards.
- Review card 800×470 r24, centred:
  - TypeMark 40, "Decision · Engineering · last seen 21 days ago".
  - Title 30/700, excerpt 17/400.
  - "⇄ 8 links · 2 new backlinks since you last saw it".
  - Buttons 48h with key hints: "Got it 1" (primary), "Later 2", "Open O", "Skip S".
  - "Next review in about 2 months".
- Footnote: "Review picks notes you haven't opened in a while and spaces them out (SM-2-lite). Turn it off in Settings."
- **Features**:
  - Spaced-repetition scheduling per object (SM-2-lite: interval/ease/next-due).
  - last-viewed tracking; "new backlinks since last seen".
  - Flashcards mode (not designed further); setting to disable.

### 26 · Graph — explore
- Breadcrumb "<object> / Graph"; full-bleed canvas.
- Controls card 360×120 r14: "Local graph", segmented 1 hop | 2 hops, Switch "Show tags", "Colours show object type. Click a node to focus it."
- "✕ Close  Esc" button at the top-right.
- Nodes: centre "This note" (large, glowing); 1-hop nodes labelled 13/500; 2-hop nodes smaller, 11/500.
- Hover card 260×100 r12: title 13/700 + "Decision · 8 links · Enter to open".
- **Features**: link graph queries (1–2 hops); tag nodes; focus/navigate by node; keyboard open.

### 27 · Prompts
- Prompts active; breadcrumb "Library / Prompts".
- "Prompts — Reusable instructions you run on notes"; "+ New prompt".
- Search field 360×40 r10 "⌕ Search prompts…"; category chips All · summarization · writing · research · review.
- Prompt cards 368×212 r16, 3-col grid, gap 16:
  - ◆ icon tile 36, title 16/700, "when to use" 13/400, category chip, usage "12 runs · today" 12/400.
  - "Use on…" small button.
- "Use on…" opens an object picker popover 340×232 r12: search input 36h, option rows 40h (TypeMark 24 + title), footnote "Runs "Find gaps in my argument" on the chosen note".
- **Features**: prompt library objects (title, when-to-use description, category, run stats); run prompt on a chosen object.

### 28 · Trash
- Trash active.
- "12 objects · each is deleted for good 30 days after you trash it"; "Empty trash" secondary button.
- Table 1128 r14:
  - Header: Title · Trashed · Deletes for good.
  - Rows 56h: checkbox, TypeMark 24, title 14/600, trashed date, countdown "in 30 days" → "tomorrow" (warning colour at ≤7 days, danger at ≤2), "Restore" (accent link) and "Delete for good".
  - "Showing 6 of 12 · Load more".
- Confirm modal 480×200 r16: "Delete "Old landing page copy" for good? This also deletes its 2 attached files. You can't undo this." Cancel / Delete for good (danger).
- Toast: ""Q3 retro notes" restored  Open  Undo".
- **Features**: soft delete with `trashed_at` and 30-day purge job; restore; hard delete cascades to files; empty trash.

### 29 · Settings — domains & tags
- Settings sub-nav (12 items, adds Object types + Connected apps); Domains & tags active.
- Intro: "Domains are broad areas. Tags are free labels. Names ignore capitals: "Work" and "work" are the same."
- **Domains** card 424w:
  - "+ New". Rows 400×42 r8: colour square, name, count right. Nested rows indented (Search, AI under Engineering).
  - Inline rename field with error: ""work" is already used by the domain "Work"."
  - Footnote: "Nesting (Engineering › Search) is planned for Phase 5."
- **Tags** card 432w: "+ New", filter "⌕ Filter 86 tags", tag cloud chips "#search 14" (name + count), help: "Click a tag to rename, recolour or delete it. Deleting asks first and says how many objects use it."
- **Features**: domains (coloured, counted, case-insensitive unique, nesting in Phase 5); tags (case-insensitive, recolour, rename, delete with impact count).

### 30 · Settings — profile
- Profile card 872×300:
  - Avatar 64 + "Change photo".
  - Name / Email (400w inputs; "✓ Confirmed").
  - Timezone select "Africa/Accra (GMT+0) · detected" + "Used for "today", due dates and reminders."
- Password card: "Change password" ("You'll be asked for your current password and a quick check.").
- Danger zone (red-outlined card): "Delete account — Deletes all your objects, files and AI keys for good. Download a backup first." with "Download backup" and "Delete account…".
- **Features**: avatar upload; detected timezone stored on the profile; re-auth for password change; account deletion; full backup export.

### 31 · Settings — capture & notifications (breadcrumb "Settings / Capture")
- Capture: "Ways to save things into PKS from outside the app. Everything lands in your Inbox."
  - "✉ Email to PKS": per-user address "ana-7f3k2@in.pks.app" + Copy + "Make a new address" (rotate).
  - "🔖 Save-to-PKS button for your browser": draggable bookmarklet "+ Save to PKS".
  - "📲 Share from other apps": PWA share target ("On iPhone, use the bookmarklet or email for now.").
- Notifications card, switch rows:
  - Reminders as push notifications (On; "iPhone needs PKS installed to the Home Screen")
  - Daily email digest (Off; "at 07:30 your time")
  - Shares/edits on shared notes (On; "In-app and push.")
  - Product news (Off; "At most once a month.")
- **Features**: inbound email capture with rotatable address; bookmarklet; Web Share Target; Web Push; email digest; notification preferences.

### 32 · Import wizard
- Breadcrumb "Settings / Data & import / Import"; Data & import active.
- Stepper: ✓ Source → ✓ Upload → 3 Preview (current) → 4 Import, with connecting lines.
- Preview card 872×560:
  - "Obsidian vault · ana-vault.zip · 18.4 MB".
  - 4 stat tiles 194×84 r12 (26/800 numbers): 1,042 notes found · 3,318 [[links]] → connections · 214 images & files · 17 already in PKS · will skip.
  - Options checkboxes:
    - Folders become domains (top level) and tags (sub-folders) ✓
    - Front-matter tags become PKS tags ✓
    - Split one file into several notes at each heading ☐
  - Sample mapping table: File → Becomes → Links (e.g. "Daily/2026-10-12.md → Daily note · 12 Oct").
- Footer: "← Back", "Safe to retry: notes already imported are skipped.", "Import 1,025 notes" primary.
- **Features**: Obsidian/Markdown zip import with link resolution, folder → domain/tag mapping, dedupe (idempotent), daily-note and person detection, background job (36 shows "Import finished").

### 33 · Settings — integrations (webhooks)
- "Webhooks — Send events to your own services. 2 of 5 webhooks used." "+ Add webhook".
- Webhook cards 872×92 r16: status dot, URL 15/600, events "object.created, prompt_run.completed", health "Healthy · last delivery 4 min ago" / "Failing · 3 retries left"; "Send test", "Edit", ⋯.
- "Delivery log · api.mysite.dev" table: Time · Event · Status (500 Server error / Timed out / 200 OK) · Attempt "3 of 5" · Duration; "Retry now" on the latest failure.
- Footer: "Signing secret: shown once when created · Rotate secret".
- **Features**: outbound webhooks (limit 5) with event subscription, signed payloads, 5-attempt retry with backoff, delivery log, test send, health status.

### 34 · Settings — activity log
- "Everything that changed in your knowledge base. Times are in Africa/Accra."
- Filters: "All actions ▾", "Last 7 days ▾", "Anyone ▾", "Export CSV".
- Day groups (TODAY / YESTERDAY) of rows 56h: actor dot (colour per person, grey for System), sentence with **actor** in bold, time right. Examples: "You moved 3 objects to Trash in one action"; "System deleted for good Test notes (30 days in Trash)".
- **Features**: audit/event log (actor, action, targets; batch actions grouped; system events); CSV export; filters by action/time/actor.

### 35 · Settings — connected apps (MCP)
- "Let AI assistants like Claude search and read your notes through MCP. They only see what you can see."
- Connected app cards 872×80: icon 40, name 15/600, scope + last used ("Read & search · last used 2 h ago"; "Read only · …"), "Revoke".
- "Connect a new app": server address "https://mcp.pks.app/sse" + Copy; "You'll be asked to approve it here."
- OAuth consent modal 500×330 "Allow Claude Desktop to use PKS?":
  - Can: Search your notes; Read notes you own or that are shared with you.
  - Not requested: Create or change notes.
  - "Objects marked "Exclude from AI" are never shared." Cancel / Allow.
- **Features**: MCP server with OAuth client grants, scopes (read/search/write), revocation, last-used tracking, honouring Exclude-from-AI and RLS.

### 36 · Notifications panel
- Popover 420×620 r16 under the bell, over Home.
- "Notifications" 16/700, "Mark all read"; segmented "Unread 3 | All".
- Items 404×78 r10: icon tile 36, title 13/600, detail 12/400, time 11/400; unread dot + tint. Kinds:
  - Reminder ("Due today at 17:00")
  - Share received ("You can edit")
  - Edit on shared note ("+14 lines")
  - Ask answer saved as insight
  - Import finished ("View report")
- "See all notifications →", "Notification settings".
- **Features**: notifications table (kind, read state); reminder delivery; share/edit events; background-job completions; full notifications page implied (not designed).

### 37 · Shared with me
- "Shared with me" active (badge 1).
- "5 objects other people shared with you"; filters "Anyone ▾", "Can edit", "Can view".
- **Incoming share** banner 1128×72 r14 (frame labelled **Phase 6 accept**): "Efua Boateng wants to share "Thesis outline" with you (can view) · New · accept to add it to your library", Accept / Decline.
- List rows 1112×72 r10: TypeMark 36, title 15/600, "Note · updated 1 h ago", owner avatar 24 + "Shared by Kofi Mensah", role badge "Can edit"/"Can view", "Open".
- **Features**: shares-with-me query; role display; **share acceptance flow is Phase 6**.

### 38 · App states: offline, errors, empty, toasts (pattern board)
- "Reusable patterns used on every screen. Copy is final." The copy on this board is final.
- **Banners** (640×44): offline / back online / update + Reload / AI quota.
- **Save indicator**, 5 states (as §2).
- **Toasts**: Moved to Trash (Undo) / Link added (Open) / Couldn't upload … (too large) (✕ Dismiss). Rule: "Error toasts stay until dismissed. Others close after 6 s and pause on hover."
- **Unsaved changes guard** card: "Leave without saving? Your last change hasn't reached the server yet. It's kept on this device." Stay (primary) / Leave anyway.
- **Inline panel states**: QueryError "Couldn't load backlinks" + ↻ Retry; EmptyState "No prompts yet"; Skeleton block with its rule.
- **Full-page errors** (320×220):
  - Route error "Something went wrong / This page hit an error. Your work is saved." → Reload page, "Go to Home".
  - Forced update "PKS needs to reload / This tab is running an old version. Your unsaved edit has been kept…" → Reload now.
- **Config error** (660×120): "PKS couldn't start / … set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild."
- **Features**: offline outbox with sync count; SW version check / forced reload; route error boundary; navigation guard for unsynced edits.

### 39 · Keyboard shortcuts
- Modal 940×480 r16 over Home: "Keyboard shortcuts — Press ? any time (not while typing). Esc to close."
- Three columns (11/700 headings), rows 44 pitch with Kbd 24h boxes:
  - **Anywhere**: Search or run a command Ctrl K · Quick capture Ctrl ⇧ Q · Ask your notes Ctrl J · Go to Home G H · Go to Inbox G I · Today's note G T · Shortcuts ?
  - **In a note**: Link to a note [[ · Mention a person @ · Block menu / · Save version Ctrl ⇧ S · Pin / unpin Ctrl ⇧ P · Move to Trash Ctrl ⌫
  - **Lists & Inbox**: Move down/up J K · Open ↵ · Select X · Set type/domain/tags T D G · Link to… L · Archive E
- Also seen elsewhere:
  - Ctrl N (new note), Ctrl ⇧ F (search page), Ctrl ↵ (open in new tab / save capture), Tab (add filter in palette).
  - Review: 1/2/O/S. Accept all: A. Inbox: # (trash). Menu: P/S/E/H.
- **Features**: global shortcut layer with G-chords; list keyboard navigation; typing-context suppression.

### 40 · Object — comments & live co-editing — **Phase 6**
- Object page with presence: overlapping avatars (KM, EB) + "2 editing" beside "✓ Saved".
- Remote cursor with name label "Kofi" (44×18 r4) in the editor; commented passage highlighted.
- Side panel "Comments · 2 open", "Show resolved".
- Threads 368w r12: quoted passage chip 344×28 r6; messages (avatar 24, name 12/700, time 11/400, text 13/400, @mentions); reply field "Reply…   Resolve ✓".
- **Features (Phase 6)**: realtime collaborative editing (CRDT/presence); anchored comment threads with resolve; mentions in comments.

### 41 · Canvas / whiteboard — **Phase 6**
- Breadcrumb "Engineering / Search architecture (canvas)"; full-bleed canvas.
- Floating toolbar 300×44 r12, centred top, 7 tools 36×32 r8: select ↖, rectangle ▭, ellipse ○, pen ✎, text T, sticky 🗒 (active), connector ⇄.
- Object cards 240×112 r12 (TypeMark 24 + type, title 14/600, subtitle 11/400). Yellow sticky note 200×140. Labelled arrows ("feeds").
- Zoom control 112×36 "− 85% +" at the bottom-right.
- Hint: "Drag objects from search onto the canvas · arrows become links".
- **Features (Phase 6)**: Canvas object type embedding live object cards; arrows create typed links (label = link label); sticky notes; zoom/pan.

### 42 · Saved view — gallery
- Pinned "Reading list" active; breadcrumb "Views / Reading list"; Gallery active.
- "58 bookmarks and papers · cards show the cover image".
- Filters: "Domain is Reading ✕", "Type is Bookmark, Research paper ✕", "Sort: Added ↓".
- Cards 270×314 r14, 4-col grid, gap 16:
  - Cover 270×150 (image / gradient fallback).
  - TypeMark 24 + type 11/400.
  - Title 15/700 (2 lines).
  - Source domain 12/400 ("ncase.me", "Book · Ahrens") at the bottom, with an optional "✓ Read" 12/600.
- **Features**: cover image on objects (from URL unfurl); read/unread state on bookmarks (also implied by saved search "Reading: unread bookmarks"); gallery layout.

---

## 4. Feature implications (rollup)

- **Object model**:
  - Typed objects (13 built-in + custom types) with status, domain, tags, aliases, due, reminder, source, cover image, pinned, archived, inbox (untriaged), trashed_at, exclude_from_ai, read flag.
  - Custom properties per type; 9 field types including Relation and Person.
- **Links**: `[[ ]]` links with create-on-link; backlinks with context; unlinked mentions; AI link suggestions; labelled links (canvas); graph queries up to 2 hops.
- **Capture and Inbox**:
  - Quick capture with inline parsing.
  - URL unfurl into a Bookmark.
  - Attachments, voice and image capture.
  - Email-in address, bookmarklet, PWA share target.
  - Inbox triage with AI suggestions and Archive.
- **Search**: keyword (tsquery + trigram) plus semantic (pgvector) hybrid; attachment text; operators; facets; saved searches; command palette with offline cache.
- **AI**:
  - Ask (RAG, passage citations, scope, save as Insight, feedback, chats).
  - Prompt library, run on objects with context, streaming, truncation notice, run history.
  - Per-provider daily quotas, BYO keys, default provider.
  - AI-written badge everywhere.
  - MCP server with OAuth consent.
- **Views**: saved views (filter/sort/group/columns/layout) in 6 layouts (List, Table, Board, Calendar, Gallery, Timeline — Timeline not designed); pin views to the sidebar; bulk edit; inline edit; drag to change property or date.
- **Daily and review**: daily notes with date strip; on-this-day; spaced-repetition review queue (SM-2-lite) with Flashcards mode.
- **Versioning and sync**: auto-coalesced versions (≤1 per 10 min) plus manual save; diff and restore; edit-conflict resolution; offline outbox; save indicator; unsaved-changes guard; forced update.
- **Sharing**: per-object view/edit shares, pending invites by email, shared-with-me, notifications.
  - Phase 6: share acceptance, comments, live co-editing, canvas.
  - Later: public links.
- **Account and settings**:
  - Turnstile auth, email confirmation, password reset, timezone, avatar.
  - Account deletion and backup.
  - Notifications (push, digest).
  - Webhooks with delivery log.
  - Activity/audit log with CSV.
  - Import wizard (Obsidian/Markdown).
  - Per-object export (md/html/pdf/docx/json).
  - Domains (nesting in Phase 5) and tags management.
