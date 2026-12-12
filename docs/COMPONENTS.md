# Frontend Components Inventory

This document defines the modular Next.js (JavaScript) component architecture needed to recreate the Zoom web application with high visual fidelity and clean state separation.

---

## 1. App Shell & Navigation Components
| Component | Screens Used | Props / Responsibilities | Visual Notes |
| :--- | :--- | :--- | :--- |
| `AppTopBar` | Dashboard, Meetings, Settings | `user`, `onSearchOpen`, `onQuickJoin` | `56px` `#FFFFFF` bar, `zoom \| Workplace` logo, `Search (⌘K)` pill, `Upgrade`/`Download` pills, avatar with green status dot |
| `WorkspaceRail` | Dashboard, Meetings, Settings | `activeRoute` (`home`, `meetings`, `recordings`, `settings`) | `66px` `#F2F4F6` vertical rail (`#FFFFFF` active card), bottom-pinned `Settings` |
| `SearchCommandModal` | Global (`⌘K`) | `isOpen`, `meetings`, `onSelectMeeting` | Quick jump to upcoming/recent meetings or join by ID |
| `ProfileMenuPopover` | Global (Avatar click) | `user`, `onUpdateName` | Shows display name, status indicator, and placeholder profile/settings links |
| `SettingsPlaceholderView` | Settings route | `audioDevices`, `videoDevices`, `defaultName` | Functional local preferences (default display name, camera/mic defaults) + clearly labeled Zoom settings placeholders |

---

## 2. Dashboard & Meeting Management Components
| Component | Screens Used | Props / Responsibilities | Visual Notes |
| :--- | :--- | :--- | :--- |
| `ClockHero` | Dashboard | `now` (live client clock) | Centered `1:07 PM` (`36px–40px` SemiBold) + `Saturday, December 12` subtitle |
| `QuickActionGrid` | Dashboard | `onNewMeeting`, `onNewMeetingWithOptions`, `onOpenJoin`, `onNavigateSchedule` | 3 square `56px` rounded tiles: orange `#FF742E` `New meeting v`, blue `#0F71EB` `Join`, blue `#0F71EB` `Schedule` |
| `WorkspaceFeatureChips` | Dashboard | `onOpenRecordings`, `onOpenSummaries`, `onOpenNotes` | 3 horizontal pill cards (`Recordings`, `Summaries`, `My Notes`) with tinted icon badges |
| `AgendaCard` | Dashboard | `selectedDate`, `meetings`, `onDateChange`, `onStart`, `onJoin`, `onCopyInvite` | Rounded `12px` card with dismissible info banner, `Today` + `< >` stepper, list of meetings or beach-umbrella empty state |
| `MeetingsListView` | Upcoming & Recent Meetings | `tab` (`upcoming` \| `recent`), `meetings`, `onAction` | Tabbed list view with date grouping, meeting cards, `Start`/`Join`, `Copy Invitation`, `Edit`, `Delete` |
| `MeetingListItem` | Dashboard, Upcoming, Recent | `meeting`, `variant` (`upcoming` \| `recent`), `onStart`, `onJoin`, `onCopyInvite`, `onDelete` | Time range, title, formatted ID (`123 456 7890`), status badge, hover/always-visible action buttons |
| `ScheduleMeetingForm` | Schedule Meeting | `initialValues`, `onSubmit`, `onCancel` | Two-column form: Topic, `+ Add Description`, Date/Time/AM-PM, Duration (`hr`/`min`), Time Zone, Meeting ID mode, Passcode, Waiting Room, Video defaults |

---

## 3. Join & Pre-Join Components
| Component | Screens Used | Props / Responsibilities | Visual Notes |
| :--- | :--- | :--- | :--- |
| `JoinMeetingModal` | Dashboard, Unauth Landing | `isOpen`, `onClose`, `onResolvedMeeting` | `450px` Prism modal (`16px` radius), numeric auto-grouping input, `Cancel` (`#E8F2FD`) + `Join` (`#0F71EB` / disabled `#EFF1F3`), inline validation error |
| `JoinMeetingStandalone` | `/join` & `/join/[id]` | `initialCode` | Public join page matching `zoom.us/join` + link validation before redirecting to Pre-Join |
| `PreJoinStage` | Pre-Join (`/meeting/[id]/prejoin`) | `meeting`, `initialName`, `onJoinRoom` | 2-column split: left `VideoPreviewCard`, right `EnterMeetingInfoForm` |
| `VideoPreviewCard` | Pre-Join | `stream`, `audioEnabled`, `videoEnabled`, `permissionError`, `onToggleAudio`, `onToggleVideo`, `onSelectDevice` | `#252525` `12px`-radius video stage, top `#0A0A0A` permission banner, centered `#4B4B4B` silhouette fallback, bottom floating `#0A0A0A` media pill + `Backgrounds` pill |
| `EnterMeetingInfoForm` | Pre-Join | `meetingTitle`, `displayName`, `rememberName`, `isSubmitting`, `error`, `onSubmit` | `"Enter Meeting Info"` heading, `"Your Name"` input, `"Remember my name"` checkbox, full-width `#0B73EE` `Join` CTA, legal caption |

---

## 4. Live Meeting Room & In-Meeting Controls
| Component | Screens Used | Props / Responsibilities | Visual Notes |
| :--- | :--- | :--- | :--- |
| `MeetingRoomShell` | Live Meeting Room | `meeting`, `localPeer`, `remotePeers`, `layoutMode`, `sidebarOpen` | Full-viewport `#121619` / `#1E1F21` layout managing WebSocket signaling and WebRTC peer connections |
| `MeetingTopBar` | Live Meeting Room | `title`, `meetingId`, `elapsedSeconds`, `layoutMode`, `onToggleLayout`, `onOpenInfo` | `38px` `#121619` bar with `(i)` + title left; green security shield, timer, and `View` (`⊞`) switcher right |
| `VideoGrid` | Live Meeting Room | `participants`, `activeSpeakerId`, `layoutMode` (`gallery` \| `speaker`), `localStream`, `remoteStreams` | Dynamic CSS grid (`1x1`, `1x2`, `2x2`, `3x3`) with `6px–8px` gap or Speaker spotlight + thumbnail strip |
| `VideoTile` | Live Meeting Room | `participant`, `stream`, `isActiveSpeaker`, `isLocal` | `8px–10px` radius `#252525` tile, mirrored local video, `2px solid #46B358` active speaker border, avatar fallback, bottom-left name + mute pill |
| `MeetingControlBar` | Live Meeting Room | `audioOn`, `videoOn`, `isSharing`, `participantCount`, `isHost`, `onToggle*`, `onOpenEndDialog` | `60px` `#121619` bar: Left (`Audio ^`, `Video ^`), Center (`Participants [4] ^`, `Chat`, `Share ^`, `Host tools`, `More`), Right (red `End` / `Leave`) |
| `ParticipantsSidebar` | Live Meeting Room | `isOpen`, `participants`, `isHost`, `searchQuery`, `onMutePeer`, `onMuteAll`, `onRemovePeer`, `onOpenInvite`, `onClose` | `280px` `#1E1F21` right panel with search input, `Joined (N)` collapsible list, host controls, bottom `#28292B` pill row (`+ Invite`, `Mute all`, `Settings`) |
| `ParticipantRow` | Participants Sidebar | `participant`, `isHostViewer`, `onMute`, `onRemove` | `28px` circular avatar, name + `(Host, you)` tag, mic/cam status icons, `...` host action menu |
| `InviteLinkDialog` | Meeting Room, Dashboard, Upcoming | `isOpen`, `meeting`, `onClose` | Modal displaying Meeting ID, copyable URL (`/join/[id]`), formatted invitation preview, and `Copy Invite Link` feedback |
| `EndLeaveDialog` | Live Meeting Room | `isOpen`, `isHost`, `onEndForAll`, `onLeave`, `onClose` | Anchored/centered confirmation dialog: Host sees red `End Meeting for All` + `Leave Meeting` + `Cancel`; Participant sees red `Leave Meeting` + `Cancel` |
| `MeetingChatDrawer` | Live Meeting Room (Optional Bonus) | `isOpen`, `messages`, `onSendMessage` | Slide-over or tabbed right drawer synced over WebSocket |

---

## 5. Shared UI Primitives (Prism-Inspired)
- `Button` (`variant`: `primary`, `secondary-tint`, `outline`, `danger`, `dark-pill`; `size`: `sm`, `md`, `lg`; `disabled`)
- `TextInput` & `TextArea` (label, error state, helper text, optional leading icon)
- `SelectDropdown` (date/time/duration/timezone styled dropdowns)
- `Modal` (accessible backdrop, `16px` radius, `Esc` & overlay-click close, focus trap)
- `Toast` (non-blocking confirmations like `"Invitation link copied"`, `"Host muted your microphone"`, `"Meeting ended by host"`)
- `Badge` / `Avatar` (circular initials fallback + green presence dot)
