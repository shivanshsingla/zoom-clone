# Design Tokens — Zoom Web Application Reference

All values below are derived from:
1. **Pixel sampling and visual inspection** of the reference screenshots in `docs/references/` (`dashboard.png`, `schedule-meeting.png`, `prejoin.png`, `meeting-room.png`, `unauthenticated-landing.png`, `join-meeting.png`, `join-app-prompt.png`, `zoom-us-join.png`).
2. **REA DOM/CSS inspection** of `https://app.zoom.us/wc` (`body.prism-light`, `prism-Button-*`, `join-meeting-modal__*` classes).

Items marked **[Observed]** come directly from inspected screenshots or REA DOM captures. Items marked **[Estimated / Assumption]** are proportional measurements or standard CSS equivalents inferred from visual inspection because live authenticated CSS inspection was unavailable.

---

## 1. Color Palette

### 1.1 Light Mode Surfaces (Dashboard, Auth Landing, Modals, Pre-Join Form, Schedule Portal)
| Token | Hex Value | Usage | Source |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FFFFFF` | Primary page background (Dashboard main area, Unauth landing, Pre-join right pane, Schedule form body) | [Observed] `dashboard.png`, `prejoin.png` |
| `--bg-rail` | `#F2F4F6` | Dashboard left navigation rail background | [Observed] `dashboard.png` |
| `--bg-portal-sidebar` | `#F7F6FB` | Zoom web portal left sidebar background (Schedule Meeting) | [Observed] `schedule-meeting.png` |
| `--bg-surface-subtle` | `#EFF1F3` | Top-bar search input pill (`Search (⌘K)`), disabled button fill | [Observed] `dashboard.png`, `join-meeting.png` |
| `--bg-surface-hover` | `#FAFCFF` | Subtle hover / soft card tint | [Observed] `dashboard.png` |
| `--bg-promo-blue` | `#F2F8FF` | Top-right "Download the Zoom app" card on unauthenticated landing | [Observed] `unauthenticated-landing.png` |
| `--bg-info-banner` | `#E8F2FD` / `#FAFCFF` | Calendar connect info banner tint & secondary button hover | [Observed] `dashboard.png` |
| `--bg-promo-green` | `#F0F9F4` | Top announcement banner on Schedule portal | [Observed] `schedule-meeting.png` |
| `--bg-warning-banner` | `#FFFBF5` | Basic plan 40-min limit & calendar invite warning callout background | [Observed] `schedule-meeting.png` |
| `--border-warning` | `#F9F1E7` | Warning callout border (with warm amber outline) | [Observed] `schedule-meeting.png` |
| `--border-default` | `#E6E9ED` | Card borders, input borders, dividers, chip outlines | [Observed] `dashboard.png`, `join-meeting.png` |
| `--footer-portal-bg` | `#38394D` | Zoom web portal dark footer background | [Observed] `schedule-meeting.png` |

### 1.2 Brand & Action Colors
| Token | Hex Value | Usage | Source |
| :--- | :--- | :--- | :--- |
| `--zoom-blue-brand` | `#0B5CFF` | Zoom wordmark logo, primary focus rings | [Observed] `unauthenticated-landing.png`, `dashboard.png` |
| `--zoom-blue-primary` | `#0F71EB` / `#0B73EE` | Primary CTA buttons (`Upgrade`, `Join` pre-join, `Join` tile, `Schedule` tile, `Save`) | [Observed] `dashboard.png`, `prejoin.png`, `schedule-meeting.png` |
| `--zoom-blue-hover` | `#0D6BDE` / `#096EE0` | Primary button hover / `Sign In` / `Join in app` fill | [Observed] `unauthenticated-landing.png`, `join-app-prompt.png` |
| `--zoom-blue-tint-btn` | `#E8F2FD` (approx.) | Tinted secondary button (`Cancel` in Join modal, `Join in browser`, `Download`) | [Observed] `join-meeting.png`, `join-app-prompt.png`, `dashboard.png` |
| `--zoom-orange-meeting` | `#FF742E` | "New meeting" quick-action icon tile background | [Observed] `dashboard.png` |

### 1.3 Text Colors (Light Mode)
| Token | Hex Value | Usage | Source |
| :--- | :--- | :--- | :--- |
| `--text-primary` | `#0D213F` / `#02031F` | Headings (`Workplace`, `1:07 PM`, `Enter Meeting Info`, `Schedule Meeting`) | [Observed] `unauthenticated-landing.png`, `schedule-meeting.png` |
| `--text-body` | `#2A2B2D` | Standard body text, labels, navigation text | [Observed] `unauthenticated-landing.png` |
| `--text-muted` | `#68696B` / `#86909F` | Date subtitle (`Saturday, December 12`), empty state text, footer links, disabled text | [Observed] `dashboard.png`, `unauthenticated-landing.png` |
| `--text-link` | `#0F71EB` | Inline links (`Connect now`, `Terms of Service`, `Back to Meetings`, `Add Description`) | [Observed] `dashboard.png`, `prejoin.png`, `schedule-meeting.png` |

### 1.4 Dark Mode Surfaces (Pre-Join Video Stage & Live Meeting Room)
| Token | Hex Value | Usage | Source |
| :--- | :--- | :--- | :--- |
| `--dark-chrome-bg` | `#121619` | Meeting room top bar and bottom control toolbar | [Observed] `meeting-room.png` |
| `--dark-stage-bg` | `#1E1F21` | Meeting room main stage and Participants sidebar background | [Observed] `meeting-room.png` |
| `--dark-video-canvas` | `#252525` | Pre-join camera preview container background | [Observed] `prejoin.png` |
| `--dark-avatar-tile` | `#4B4B4B` | Camera-off centered silhouette square container | [Observed] `prejoin.png` |
| `--dark-overlay-pill` | `#0A0A0A` (approx. 85%–90% opacity) | Pre-join media control bar, `Backgrounds` pill, camera warning pill | [Observed] `prejoin.png` |
| `--dark-button-bg` | `#28292B` / `#2F3032` | Sidebar footer pills (`+ Invite`, `Mute all`, `Settings`), dark search input | [Observed] `meeting-room.png` |
| `--active-speaker-green` | `#46B358` | Active speaker video tile 2px border | [Observed] `meeting-room.png` |
| `--danger-end-red` | `#A4453F` (sampled JPEG) / `#E02828` [Estimated] | `End` meeting button icon/fill and muted mic indicator | [Observed] `meeting-room.png` |
| `--host-badge-blue` | `#1454BF` / `#2363CE` | Verified/Host badge, name pill mic/chevron accent | [Observed] `meeting-room.png` |
| `--dark-text-primary` | `#FFFFFF` | Meeting title, participant names, toolbar labels | [Observed] `meeting-room.png`, `prejoin.png` |
| `--dark-text-muted` | `#939BA4` | Secondary labels (`RSVP: Yes`, `Not joined (2)`, placeholders) | [Observed] `meeting-room.png` |

---

## 2. Typography

| Role | Font Stack | Size | Weight | Line Height | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| System UI Base | `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif` (`sans-serif` observed in DOM) | `14px` | `400` | `20px` | [Observed/Estimated] `rec2_settle-join.html`, screenshots |
| Hero Clock (`1:07 PM`) | System UI | `36px–40px` | `600` (SemiBold) | `1.15` | [Estimated] `dashboard.png` |
| Wordmark Subtitle (`Workplace`) | System UI | `28px–32px` | `600` (SemiBold) | `1.2` | [Estimated] `unauthenticated-landing.png` |
| Page Title (`Schedule Meeting`, `Join Meeting`, `Enter Meeting Info`) | System UI | `20px–24px` | `600`–`700` | `1.3` | [Estimated] `schedule-meeting.png`, `prejoin.png` |
| Modal Title (`Join Meeting`, `Join in Zoom Workplace app?`) | System UI | `18px–20px` | `600`–`700` | `1.35` | [Estimated] `join-meeting.png`, `join-app-prompt.png` |
| Section Header (`Participants`, `Today, Dec 12`) | System UI | `14px–16px` | `600` | `1.4` | [Estimated] `dashboard.png`, `meeting-room.png` |
| Form Label / Input Text | System UI | `13px–14px` | `500` (label) / `400` (value) | `20px` | [Estimated] `join-meeting.png`, `schedule-meeting.png` |
| Button Label | System UI | `13px–14px` | `500`–`600` | `1` | [Estimated] all screenshots |
| Micro / Caption / Badge (`RSVP: Yes`, rail labels, tile names) | System UI | `11px–12px` | `400`–`500` | `1.3` | [Estimated] `dashboard.png`, `meeting-room.png` |

---

## 3. Spacing, Layout & Dimensions

| Element | Dimension / Value | Source |
| :--- | :--- | :--- |
| Dashboard Top Header Height | `56px` | [Estimated] `dashboard.png` |
| Dashboard Left Icon Rail Width | `64px–68px` (rail items ~`52px × 52px`) | [Estimated] `dashboard.png` |
| Schedule Portal Left Sidebar Width | `200px–220px` | [Estimated] `schedule-meeting.png` |
| Quick Action Tile (`New meeting`, `Join`, `Schedule`) | `56px × 56px` icon box (or `60px × 60px`), rounded square | [Estimated] `dashboard.png` |
| Quick Action Tile Gap | `32px–40px` horizontal gap between tiles | [Estimated] `dashboard.png` |
| Feature Chip (`Recordings`, `Summaries`, `My Notes`) | Height `44px–48px`, padding `10px 16px`, gap `12px` | [Estimated] `dashboard.png` |
| Agenda Card Width (Dashboard) | Max-width `~460px–520px`, centered | [Estimated] `dashboard.png` |
| Join Modal Width | `~440px–460px`, padding `24px` | [Estimated] `join-meeting.png` |
| Pre-Join Container | 2-column split: left preview `~560px–600px` (`16:9` / `16:10`), right form `~340px–380px`, gap `32px–48px` | [Estimated] `prejoin.png` |
| Form Input Height | `38px–42px` (modal/pre-join), `34px–36px` (schedule portal), horizontal padding `12px` | [Estimated] `join-meeting.png`, `schedule-meeting.png` |
| Primary Button Height | `36px–40px` (standard), `44px` (landing stacked buttons `~240px` wide) | [Estimated] `unauthenticated-landing.png`, `prejoin.png` |
| Meeting Room Top Bar Height | `36px–40px` | [Estimated] `meeting-room.png` |
| Meeting Room Bottom Control Bar Height | `56px–64px` | [Estimated] `meeting-room.png` |
| Meeting Room Participants Sidebar Width | `260px–300px` | [Estimated] `meeting-room.png` |
| Gallery Video Tile Gap | `6px–8px` | [Estimated] `meeting-room.png` |

---

## 4. Border Radius

| Component | Border Radius | Source |
| :--- | :--- | :--- |
| Modals (`Join Meeting`, `Join in Zoom Workplace app?`) | `16px` | [Observed/Estimated] `join-meeting.png`, `join-app-prompt.png` |
| Quick Action Icon Tiles (`New meeting`, `Join`, `Schedule`) | `16px` (squircle-like rounded square) | [Observed/Estimated] `dashboard.png` |
| Video Preview Container (`prejoin.png`) | `12px` | [Observed/Estimated] `prejoin.png` |
| Gallery Video Tiles (`meeting-room.png`) | `8px–10px` | [Observed/Estimated] `meeting-room.png` |
| Dashboard Cards & Feature Chips (`Recordings`, `Agenda Card`) | `10px–12px` | [Observed/Estimated] `dashboard.png` |
| Form Inputs & Select Dropdowns | `8px–10px` | [Observed/Estimated] `join-meeting.png`, `prejoin.png`, `schedule-meeting.png` |
| Standard Buttons (`Join`, `Cancel`, `Save`, `Upgrade`, `Download`) | `8px–10px` (`Join`/`Cancel`), `9999px` pill (`Support`, `Sign Up Free` on `zoom.us/join`, `Today` chip, Sidebar pills in meeting room) | [Observed] `join-meeting.png`, `zoom-us-join.png`, `meeting-room.png` |
| Floating Media Control Bar (`prejoin.png`) | `10px` (`Mute` / `Stop Video` bar) & `8px` (`Backgrounds`) | [Observed/Estimated] `prejoin.png` |
| Avatars | `50%` (`9999px`) circular in header & participants list; `16px` rounded square in pre-join camera-off placeholder | [Observed] `dashboard.png`, `meeting-room.png`, `prejoin.png` |

---

## 5. Shadows, Borders & Elevation

| Token | Value | Usage | Source |
| :--- | :--- | :--- | :--- |
| `--shadow-modal` | `0 12px 36px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.08)` | Modal dialogs (`join-meeting.png`, `join-app-prompt.png`) | [Estimated] `join-meeting.png` |
| `--shadow-card-subtle` | `0 1px 3px rgba(0, 0, 0, 0.04)` | Active rail item (`Home`), feature chips, agenda card | [Estimated] `dashboard.png` |
| `--border-hairline` | `1px solid #E6E9ED` | Outlined buttons, cards, inputs, header/sidebar dividers | [Observed/Estimated] `dashboard.png` |
| `--border-focus` | `2px solid #0B5CFF` (or `#0F71EB`) | Active input focus outline (standard Prism/Zoom focus) | [Estimated] |
| `--border-active-speaker` | `2px solid #46B358` | Active speaker video tile border in meeting room | [Observed] `meeting-room.png` |
| `--backdrop-modal` | `rgba(0, 0, 0, 0.25)` (light dim on `join-meeting.png`) / `rgba(0, 0, 0, 0.06)` on `join-app-prompt.png` | Modal overlay (`ReactModal__Overlay`) | [Observed] `join-meeting.png`, `join-app-prompt.png` |

---

## 6. Reusable Styling Rules
1. **Strict Light vs. Dark Context Split:** Pre-meeting workspace (`dashboard`, `join-meeting`, `schedule-meeting`, `prejoin`) uses crisp `#FFFFFF` primary surfaces with `#F2F4F6` / `#F7F6FB` rails and `#E6E9ED` 1px borders; in-meeting stage (`meeting-room` and video containers) switches to deep charcoal `#121619` / `#1E1F21` / `#252525` so video feeds pop.
2. **Primary Blue + Single Warm Orange Exception:** Interactive primary CTAs use Zoom Blue (`#0F71EB` / `#0B73EE`); **only** the `New meeting` instant-launch tile uses Zoom Orange (`#FF742E`).
3. **Subtle Tinted Secondary Actions:** Cancel/secondary modal buttons (`Cancel`, `Join in browser`) use `#E8F2FD`-style light blue fill with `#0F71EB` text rather than heavy gray borders, while unauthenticated landing choices (`Sign Up`, `Join Meeting`) use `1px solid` white-background outlined buttons.
4. **Compact Icon-Over-Label Controls:** Both the dashboard rail (`Home`, `Chat`, `Calendar`, `Contacts`, `More`, `Settings`) and the meeting room bottom toolbar (`Audio`, `Video`, `Participants`, `Chat`, `React`, `Share`, `Host tools`, `More`, `End`) stack a `20px` outline icon above an `11px–12px` label.
