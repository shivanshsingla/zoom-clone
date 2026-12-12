# UI Specification — Zoom Web Application Reference

This document specifies the visual layout, component hierarchy, states, and responsive behavior for all 12 screens required for the Zoom clone.

Each section explicitly marks:
- **[Observed]** — verified directly from `docs/references/*.png` or REA DOM/browser captures.
- **[Assumption / Unverified]** — inferred from related observed Zoom screens where a dedicated screenshot was unavailable.

---

## Screen 1: Home Dashboard
**Primary Reference:** [dashboard.png](references/dashboard.png) **[Observed]**

### Layout & Component Hierarchy
1. **Top Global Bar (`56px` height, `#FFFFFF`, bottom hairline border `#E6E9ED`):**
   - **Left:** `zoom` logo (`#0B5CFF`) + vertical separator `|` + `Workplace` (`#0D213F`), followed by text dropdown `Discover products v` and `Pricing`.
   - **Center:** Navigation back/forward chevrons (`< >`), clock history icon, and pill search input (`Search (⌘K)` with magnifying glass icon, `#EFF1F3` fill).
   - **Right:** `Admin Center` text link, `Download` outlined/tinted pill button, `Upgrade` solid `#0F71EB` primary button, notification bell icon, and `32px` circular user avatar with bottom-right green availability dot.
2. **Left Navigation Rail (`~66px` width, `#F2F4F6` background):**
   - Vertical stack of icon-above-label items:
     - `Home` (active state: `#FFFFFF` rounded tile with subtle border/shadow, dark icon/label)
     - `Chat`
     - `Calendar`
     - `Contacts`
     - `More` (`...`)
   - **Pinned Bottom:** `Settings` (gear icon).
3. **Main Content Workspace (`#FFFFFF`, centered single-column stack):**
   - **Time & Date Block:** Centered large time (`1:07 PM`, `36px–40px` SemiBold) and muted date subtitle (`Saturday, December 12`, `#68696B`).
   - **Primary Quick-Action Row (3 tiles, horizontal gap ~`36px`):**
     - `New meeting v` (`#FF742E` orange `56px` rounded-square icon button with white camera icon + label with downward caret below).
     - `Join` (`#0F71EB` blue `56px` rounded-square icon button with white `+` inside rounded box + label below).
     - `Schedule` (`#0F71EB` blue `56px` rounded-square icon button with calendar-day badge + label below).
   - **Workspace Shortcuts Row (3 pill cards):**
     - `Recordings` (soft pink/red icon tile), `Summaries` (soft periwinkle icon tile), `My Notes` (soft lavender/blue icon tile); white `#FFFFFF` background, `1px solid #E6E9ED`, `10px–12px` radius.
   - **Calendar & Meetings Agenda Card (`~480px` width, rounded `12px`, `1px solid #E6E9ED`):**
     - **Top Info Banner:** Soft blue-tinted box (`#E8F2FD` border / `#FAFCFF` fill) with blue `i` icon, `"You haven't connected your calendar yet. Connect now to manage all your meetings and events in one place."`, and right-aligned `×` dismiss button.
     - **Date Header:** Centered `Today, Dec 12 v` dropdown selector.
     - **Agenda Toolbar:** Left `Today` pill button + `<` `>` day navigation chevrons; right `...` overflow button.
     - **Empty State:** Centered pale beach-umbrella illustration + `"No meetings scheduled."` muted caption (`#68696B`).

### States & Responsive Behavior
- **Populated State [Assumption]:** Replaces the empty-state illustration inside the Agenda Card with chronological meeting cards showing time range, meeting title, Meeting ID, and quick `Start` / `Join` + `Copy Invitation` actions.
- **Responsive [Assumption]:** On narrow/mobile screens (`<768px`), the top bar collapses secondary links (`Discover products`, `Pricing`, `Admin Center`), and the left icon rail moves to a bottom navigation bar or hamburger drawer.

---

## Screen 2: New Meeting Workflow (Instant Meeting)
**Primary Reference:** [dashboard.png](references/dashboard.png) (`New meeting v` control) + [prejoin.png](references/prejoin.png) / [meeting-room.png](references/meeting-room.png) **[Partially Observed]**

### Layout & Behavior
- **Trigger [Observed]:** Orange `#FF742E` `New meeting` tile with split/chevron indicator `New meeting v` on the Home Dashboard.
- **Main Tile Click:** Immediately creates a unique meeting ID/room in the backend and navigates to either the Pre-join screen (`prejoin.png`) or directly into the Live Meeting Room (`meeting-room.png`) as Host.
- **Dropdown Caret (`v`) [Assumption / Unverified]:** Opens a compact popover menu (`#FFFFFF`, `12px` radius, modal shadow) with quick toggles such as `Start with video` (checkbox/toggle) and `Use my Personal Meeting ID (PMI)`.

---

## Screen 3 & 4: Join Meeting Form, Meeting ID & Invitation Link Entry
**Primary References:**
- Modal flow: [join-meeting.png](references/join-meeting.png) **[Observed]**
- App vs. Browser choice prompt: [join-app-prompt.png](references/join-app-prompt.png) **[Observed]**
- Public standalone page: [zoom-us-join.png](references/zoom-us-join.png) **[Observed]**
- Unauthenticated landing entry: [unauthenticated-landing.png](references/unauthenticated-landing.png) **[Observed]**

### Layout & Component Hierarchy (Web Client Modal — `app.zoom.us/wc`)
1. **Overlay:** Full-viewport dim backdrop (`rgba(0,0,0,0.25)`), centered white card (`~450px` wide, `16px` radius, `24px` padding, soft elevation shadow).
2. **Header:** Left-aligned `"Join Meeting"` (`20px`, Bold).
3. **Form Body:**
   - Label: `"Meeting ID or Personal Link Name"` (`13px`, `#2A2B2D`).
   - Input: Rounded text box (`40px` height, `8px` radius, `1px solid #C5CBD3` / `#E6E9ED`, `12px` horizontal padding).
   - **Auto-formatting [Observed via REA]:** Numeric meeting IDs auto-format into 3-digit/4-digit groups while typing (e.g., `0000000000` -> `000 000 0000`). Should also accept full invitation URLs (extracting the meeting ID / token cleanly).
4. **Footer Action Row (Right-aligned, `12px` gap):**
   - `Cancel` button: `#E8F2FD` / light blue-tinted secondary fill, `#0F71EB` text, `8px` radius.
   - `Join` button: Disabled `#EFF1F3` fill with `#939BA4` text while empty (`prism-Button-disabled` observed in DOM); turns `#0F71EB` solid blue with `#FFFFFF` text when valid text is entered.
5. **Secondary Standalone Variant (`zoom.us/join`):**
   - Top bar (`zoom` logo left, outlined pill `Support` + solid blue pill `Sign Up Free` right).
   - Centered column (`~360px` wide): `Join Meeting` H1, labeled input with `"Enter Meeting ID or Personal Link Name"` placeholder, legal disclaimer (`Terms of Services` and `Privacy Statement`), full-width `Join` button, and `"Join a meeting from an H.323/SIP room system"` link below.
6. **Validation & Error State [Observed via REA]:**
   - Submitting a non-existent ID (`000 000 0000`) and choosing browser join displays a clean full-screen error state with top-left `< Back` button and centered bold message: `"This meeting link is invalid (3,001)"` (in our clone, show clear inline/page validation errors for malformed IDs, non-existent meetings, or expired meetings).

---

## Screen 5: Pre-Join Camera & Microphone Preview
**Primary Reference:** [prejoin.png](references/prejoin.png) **[Observed]**

### Layout & Component Hierarchy
Centered two-column split layout on `#FFFFFF` background:
1. **Left Column — Video Preview Container (`~58%` width, `16:10` / `16:9` aspect ratio, `#252525` background, `12px` radius):**
   - **Top Overlay Banner (conditional when camera permission blocked/denied):** Full-width floating dark `#0A0A0A` rounded bar (`10px` radius) with amber warning triangle icon, `"Enable camera access in your browser's address bar and refresh the page."`, and blue `"Learn more"` link.
   - **Center Avatar State (when camera is off or unavailable):** Centered `#4B4B4B` rounded square (`~128px × 128px`, `16px` radius) with dark user silhouette icon. When camera is active, live mirrored `<video>` stream fills the `#252525` container.
   - **Bottom-Center Media Pill (`#0A0A0A`, `10px` radius):** Two grouped icon-over-label controls:
     - `Mute` / `Unmute` microphone icon + small `^` device selector caret.
     - `Stop Video` / `Start Video` camera icon (with small red/amber warning triangle badge when permission blocked) + small `^` device selector caret.
   - **Bottom-Right Utility Pill (`#0A0A0A`, `8px` radius):** `Backgrounds` button with virtual-background icon.
2. **Right Column — Meeting Entry Form (`~36%` width, vertically centered):**
   - Heading: `"Enter Meeting Info"` (centered, `20px–22px`, Bold, `#0D213F`).
   - Label: `"Your Name"` (`13px`, `#2A2B2D`, left-aligned).
   - Input: Rounded text field (`40px` height, `8px` radius, `1px solid #C5CBD3`).
   - Checkbox row: `"Remember my name for future meetings"` (`13px`).
   - Primary CTA: Full-width solid `#0B73EE` `Join` button (`40px–42px` height, `8px` radius, `#FFFFFF` SemiBold). Disabled if display name is empty.
   - Legal caption below: `"By clicking 'Join', you agree to our Terms of Service and Privacy Statement."` (`12px`, `#68696B` with `#0F71EB` links).

### Responsive Behavior [Assumption]
- Below `900px` viewport width, stacks vertically: video preview on top, `"Enter Meeting Info"` form below.

---

## Screen 6: Schedule Meeting Form
**Primary Reference:** [schedule-meeting.png](references/schedule-meeting.png) **[Observed]**

### Layout & Component Hierarchy
1. **Top Portal Header & Announcement Strip:**
   - Top bar with `zoom` logo left, primary nav (`Products`, `Solutions`, `Resources`, `Plans & Pricing`), right utility links (`Schedule`, `Join`, `Host v`, `Web App v`, avatar).
   - Optional slim announcement banner (`#F0F9F4` light green background, green checkmark icon, dismiss `×`).
2. **Left Portal Sidebar (`~200px`, `#F7F6FB` background):**
   - `Home`, `My Products` section (`Meetings` highlighted in blue `#0F71EB`, `Recordings`, `Summaries`, etc.), `My Account`, `Admin`, `Support`, and bottom outlined `Upgrade to Pro` pill button. *(For the clone, keep the sidebar focused on core sections: `Home`, `Meetings`, `Recordings` placeholder, `Settings` placeholder, `Profile` placeholder.)*
3. **Main Form Container (`#FFFFFF`):**
   - Breadcrumb link: `< Back to Meetings` (`#0F71EB`).
   - Page Title: `Schedule Meeting` (`22px–24px`, Bold, `#02031F`).
   - **Two-Column Form Grid (Left label column ~`150px` / Right controls column ~`420px`):**
     - **Topic:** `* Topic` required label + rounded text input (`My Meeting` default) + blue `+ Add Description` toggle link below (expands a `<textarea>` for meeting description).
     - **When:** Date input with calendar icon (`12/12/2026`), start time dropdown (`1:30`), AM/PM dropdown (`PM`).
     - **Duration:** Hours dropdown (`0 hr`) + Minutes dropdown (`40 min`), plus optional warm `#FFFBF5` info/warning callout box.
     - **Time Zone:** Full-width dropdown (`(GMT+5:30) India`) + `Recurring meeting` checkbox below.
     - **Invitees:** Text input (`Enter user names or email addresses`) + optional notice banner.
     - **Meeting ID:** Radio group: `Generate Automatically` (selected) vs `Personal Meeting ID`.
     - **Security:** `Passcode` checkbox + inline passcode text input; `Waiting Room` checkbox + helper description (`"Only users admitted by the host can join the meeting"`).
     - **Video:** `Host` (`on` / `off` radios) and `Participant` (`on` / `off` radios).
     - **Options:** Expandable `Show` / `Hide` link for advanced options (e.g., meeting chat / mute on entry).
   - **Form Footer:** Solid `#0B6FE9` `Save` button + outlined/tinted `Cancel` button (`8px` radius).

---

## Screen 7: Upcoming Meetings
**Primary References:** [dashboard.png](references/dashboard.png) (`Agenda Card` & `Today, Dec 12`) + [schedule-meeting.png](references/schedule-meeting.png) (`Meetings` sidebar & `< Back to Meetings` link) **[Partially Observed / Layout Inferred]**

### Observed Entry Points & Inferred List Layout
- **Observed:** Dashboard agenda card (`Today, Dec 12 v`, `Today` button, `< >` stepper, empty state `"No meetings scheduled."`) and portal `Meetings` navigation item.
- **Upcoming Meetings View [Assumption for Clone]:**
  - Accessed from the `Meetings` tab/sidebar item (and summarized on the Dashboard Agenda Card).
  - Tab header: `Upcoming` (active blue underline `#0F71EB`) | `Previous` (or `Recent`).
  - Top-right `+ Schedule a Meeting` primary blue button.
  - Grouped by date (e.g., `Today`, `Tomorrow`, `Mon, Dec 14`):
    - Each row/card (`#FFFFFF`, `1px solid #E6E9ED`, `10px` radius, `16px` padding) displays:
      - Left: Start–end time (`1:30 PM - 2:10 PM`), duration badge (`40 min`).
      - Center: Meeting Title (`Q3 Marketing Kickoff`), formatted Meeting ID (`ID: 842 190 4312`), optional description snippet.
      - Right (revealed/highlighted on hover or always visible on mobile): Solid `#0F71EB` `Start` (or `Join`) button, secondary `Copy Invitation` button, `Edit`, and `Delete` icon/button.
  - **Empty State [Observed on Dashboard]:** Beach-umbrella illustration + `"No meetings scheduled."` + quick CTA to schedule one.

---

## Screen 8: Recent & Previous Meetings
**Primary References:** [dashboard.png](references/dashboard.png) (top-bar clock history icon & `< >` date stepper) + [schedule-meeting.png](references/schedule-meeting.png) (`Meetings` portal section) **[Partially Observed / Layout Inferred]**

### Observed Entry Points & Inferred Layout
- **Observed:** Top-bar recent/history clock icon (`dashboard.png`) and portal `Meetings` section (`schedule-meeting.png`).
- **Recent / Previous Meetings View [Assumption for Clone]:**
  - Second tab (`Previous` / `Recent`) alongside `Upcoming` in the Meetings view, plus accessible via the top-bar clock popover for quick rejoin.
  - Displays completed/past meetings sorted newest-first with:
    - Date & start time (`Dec 12, 2026 • 11:00 AM`)
    - Meeting Title & Meeting ID
    - Actual or scheduled duration (`35 min`) and participant count (`4 participants`)
    - Status badge (`Ended`) and actions (`Copy Invitation` / `Meet Again` or `Delete` record).

---

## Screen 9: Live Meeting Room
**Primary Reference:** [meeting-room.png](references/meeting-room.png) **[Observed]**

### Layout & Component Hierarchy
Full-viewport dark workspace (`100vw × 100vh`, `overflow: hidden`, `#121619` chrome, `#1E1F21` stage):
1. **Top Meeting Header (`36px–40px` height, `#121619`):**
   - **Left:** Info icon `(i)` + Meeting Title (`Q3 Marketing Kickoff`, `13px–14px` `#FFFFFF`).
   - **Right:** Green security shield icon, meeting timer / indicator, Sparkle/Notes icon, and `View` switcher icon (`⊞` Gallery / Speaker view toggle).
2. **Main Video Stage (`flex: 1`, `#1E1F21` background, `8px–12px` outer padding):**
   - **Gallery View [Observed]:** Responsive CSS grid (`2×2` for 4 participants, `1×1` for 1, `1×2` for 2, `2×3` / `3×3` for 5–9) with `6px–8px` gap.
   - **Speaker View [Assumption]:** Large primary speaker tile filling stage, with horizontal strip of small participant thumbnails above or beside it.
   - **Video Tile Anatomy [Observed]:**
     - `16:9` container, `8px–10px` border-radius, `#252525` fallback background when camera is off (showing centered avatar/initials).
     - Active speaker highlight: `2px solid #46B358` bright green border (`Rocco Tapia` tile in `meeting-room.png`).
     - Bottom-left name badge: Compact translucent dark/blue pill (`You`, `Lindsay Sanchez`, `Rocco Tapia`, `Ida Gibson`) with red/crossed mic icon when muted and blue shield/menu caret.
3. **Bottom Meeting Control Bar (`~60px` height, `#121619`):**
   - **Left Group:** `Audio` (mic icon + `^` device menu caret), `Video` (camera icon + `^` device menu caret).
   - **Center Group:**
     - `Participants` (people icon + numeric badge `4` + `^` caret) — toggles Screen 10 sidebar.
     - `Chat` (speech bubble icon) — toggles in-meeting chat drawer [Assumption/Bonus].
     - `React` (heart/emoji icon) — reaction/hand-raise popover [Optional].
     - `Share` (up-arrow screen icon + `^` caret) — screen sharing via `getDisplayMedia`.
     - `Host tools` (shield icon, visible to Host) — lock meeting, waiting room, mute controls.
     - `More` (`...` icon) — secondary actions (e.g., Copy Invite Link, Fullscreen).
   - **Right Group:** Prominent red `#D9383A` / `#A4453F` `End` button (red circle-X or pill button labeled `End` for host, `Leave` for participant).

---

## Screen 10: Participants Sidebar
**Primary Reference:** [meeting-room.png](references/meeting-room.png) (right docked panel) **[Observed]**

### Layout & Component Hierarchy
Docked right panel (`260px–300px` width on desktop; overlay sheet on mobile), `#1E1F21` surface, `8px–12px` rounded card look inside dark shell:
1. **Header:** Centered `Participants` title (`14px`, SemiBold, `#FFFFFF`), top-right pop-out icon and `×` close icon.
2. **Search Box:** Rounded dark input (`#28292B`, `1px solid #3A3B3E`, `8px` radius) with magnifying glass icon and `Search` placeholder.
3. **Participant Groups:**
   - Collapsible `Joined (4) v` section header.
   - **Participant Row (`~44px` height):**
     - Left: `28px` circular avatar (photo or colored initials).
     - Center: Display name (`Nicole Lin (Host, you)`, `Tara Malik`, etc.) + verified blue icon + secondary status caption (`RSVP: Yes` or `In meeting`).
     - Right: Inline media status icons — muted mic (red/gray mic-off icon), camera status icon, and `...` action menu (Host can Mute, Ask to Unmute, Remove/Kick, Make Host).
   - Collapsible `Not joined (2) >` section header (if meeting has invited/scheduled invitees not yet connected).
4. **Sticky Bottom Footer:** 3 dark gray pill buttons (`#28292B`, `#FFFFFF` text, `9999px` radius):
   - `+ Invite` (opens Screen 11 Invitation Link Dialog)
   - `Mute all` (Host-only bulk mute action)
   - `Settings` (Host quick settings popover)

---

## Screen 11: Invitation Link Dialog
**Primary References:** Triggered from `+ Invite` in [meeting-room.png](references/meeting-room.png) (`Participants` footer) and `Copy Invitation` on Upcoming Meetings / Dashboard **[Trigger Observed; Modal Layout Assumed]**

### Observed Triggers & Designed Modal Spec [Assumption]
Because a dedicated screenshot of the Invite modal was not captured, design it using the exact Prism modal shell observed in [join-meeting.png](references/join-meeting.png) (or dark-themed variant inside `meeting-room.png`):
- **Header:** `"Invite people to join meeting"` (or `"Copy Invitation"`) + `×` close icon.
- **Body:**
  - Read-only Meeting ID display (`842 190 4312`) and Passcode (if set).
  - Read-only Shareable Invitation Link input (`https://<host>/join/<meeting-id>`) with inline `Copy Invite Link` primary `#0F71EB` button (shows `"Copied!"` confirmation toast/state for 2s).
  - Expandable `"Full Invitation Preview"` block showing formatted invite text (`Topic`, `Time`, `Join Zoom Meeting` link, `Meeting ID`) with a `Copy Invitation` button.

---

## Screen 12: Leave and End Meeting Dialogs
**Primary Reference:** Triggered from red `End` button (bottom-right of [meeting-room.png](references/meeting-room.png)) **[Trigger Observed; Dialog Layout Assumed]**

### Observed Trigger & Designed Dialog Spec [Assumption]
Because a dedicated screenshot of the End/Leave confirmation was not captured, design it following Zoom's standard bottom-right anchored popover / centered modal pattern:
- **Host View (clicking `End`):**
  - Compact dark/light card (`240px–280px` wide, `12px` radius, elevated shadow) anchored above the `End` button (or centered modal on mobile):
  - **Primary Destructive Button:** `End Meeting for All` (full-width solid red `#E02828`, `#FFFFFF` text, `8px` radius) — ends session for all connected WebSocket/WebRTC peers, updates meeting status in SQLite to `ended` (moving it to Recent/Previous meetings), and redirects everyone.
  - **Secondary Button:** `Leave Meeting` (full-width subtle dark `#2F3032` / light `#EFF1F3` button) — disconnects only the current user while keeping the room active.
  - **Tertiary / Dismiss:** `Cancel` text/subtle button or click outside / `Esc`.
- **Non-Host Participant View (clicking `Leave`):**
  - Displays only `Leave Meeting` (solid red `#E02828`) and `Cancel`.
