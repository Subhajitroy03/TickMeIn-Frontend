# TickmeIn — Animation Brief for Designers

> Purpose: explain the **whole TickmeIn system** in a short animated film.
> This brief is written for a motion designer/animator, not for engineers.
> It covers the product story, the actors, the screens, a scene-by-scene
> storyboard, and the exact visual language to match the real product.

---

## 1. One-line pitch

**TickmeIn is the calm, connected check-in system for events — from building the
guest list, to sending QR passes, to scanning people in at the door, to watching
attendance live and exporting the final report.**

Tagline already used in the product (safe to use on screen):
> **“Welcome every guest. Keep every moment moving.”**

---

## 2. What the system actually is

TickmeIn is an **event check-in platform** made of three connected parts:

1. **Admin Portal** (web app) — where organisers set everything up and watch it live.
   This is what the animation should mostly show.
2. **Check-in Counters / Scanner Devices** — the phone/tablet scanners used by staff
   at the venue door. Each device belongs to a “counter” with an assigned operator.
3. **Backend + Database + Email service** — the invisible engine that stores
   attendees, validates every scan, and sends pass emails. Shown only in the
   optional “under the hood” scene.

All three talk to each other in real time, so a scan at the door appears on the
dashboard seconds later.

```
   ORGANISER                    VENUE DOOR                    CLOUD
┌───────────────┐   passes   ┌──────────────────┐   scans   ┌──────────────────┐
│  Admin Portal │ ─────────▶ │  Counter / Device│ ────────▶ │  Backend + DB    │
│  (web app)    │ ◀───────── │  (staff scanner) │ ◀──────── │  + Email service │
└───────────────┘  live feed └──────────────────┘  verdict  └──────────────────┘
        ▲                                                              │
        └──────────────── live dashboard & reports ────────────────────┘
```

---

## 3. The people in the story

Keep the cast small and clear — 3 human roles + 1 system voice.

| Who | What they do | How to show them |
|---|---|---|
| **Organiser / Admin (Owner)** | Creates the event, builds the guest list, sends passes, watches live numbers, exports reports. Full access to everything. | A calm, confident person at a laptop. This is the main character. |
| **Moderator / Team member** | Limited access: sees the overview, attendees and scan records only. Helps review scans and fix mistakes. | Same workspace but a reduced sidebar — fewer menu items. |
| **Counter Operator** | Staff at the door holding a scanner/phone. Scans passes; sees green “accepted” or red “rejected”. | Person at a door with a phone/tablet and a small queue of guests. |
| **System voice** | Validates each scan instantly and updates everything. | Subtle UI feedback, ticks, glows — never a robot mascot. |

---

## 4. The core building blocks (glossary for the storyboard)

Use these terms and icons consistently:

- **Event** — one occasion (e.g. “The Next Chapter”), with a date and timezone.
  **Only one event can be ACTIVE at a time** (the one receiving live check-ins).
- **Attendee** — a guest. Has a **name**, an **Order ID**, a **Scan ID**, plus
  details like company, phone, email, registration type and meal preference.
- **Order ID** — the system-generated guest reference (can be numeric,
  alphanumeric, prefix + sequential, random, or custom).
- **Scan ID / Pass** — the code printed as a **QR code** or **barcode (Code 128)**
  on the guest’s pass. This is what gets scanned.
- **Dynamic Fields** — custom fields the organiser adds per event
  (text, number, email, date, yes/no, single-choice, multi-choice).
- **Counter / Device** — a check-in station: counter ID, device ID, login,
  assigned operator, live status (active/inactive), enabled/disabled.
- **Scan Attempt** — every scan, whether it passed or failed, with a reason
  (invalid code, event inactive, counter inactive, rate-limited, duplicate…).
- **Check-in Entry** — a *successful* scan that lets a guest in.
- **Mail Campaign** — a personalised pass email sent to attendees, with a daily
  quota and delivery status per recipient.
- **Role & Permission** — access is granular (e.g. `attendees:view`,
  `reports:view`, `events:manage`). The owner can grant or restrict each section.

---

## 5. The spine of the film — the 7-step journey

Every scene should feel like the next beat of this one story:

1. **Set up the event** — create it, set the date, make it active.
2. **Build the guest list** — add manually or bulk-import an Excel file.
3. **Shape the passes** — choose Order ID rules and QR or barcode format.
4. **Deliver the passes** — send personalised pass emails.
5. **Scan at the door** — guests arrive, staff scan, system says yes/no.
6. **Watch it live** — dashboard numbers climb; rejected scans get reviewed.
7. **Report and hand over** — export clean reports; control who sees what.

This maps to a simple on-screen progress motif you can reuse:
`Plan → Invite → Scan → Watch → Report`.

---

## 6. Scene-by-scene storyboard (~90 seconds)

Assumptions: **16:9, 1920×1080, 30fps**, ~90s total, no voice-over required
(on-screen text + music). Every scene uses the product’s dark-green look.

### Scene 0 — Cold open (0:00–0:06)
- **Visual:** Near-black screen. A single glowing pass fades in — a QR code inside
  a soft lime halo — then flips like a card to reveal a guest name.
- **Text:** `TickmeIn`
- **Motion:** Slow push-in, gentle floating. One soft “shimmer” across the pass.
- **Transition:** Pass becomes a light streak that wipes to the next scene.

### Scene 1 — The promise (0:06–0:16)
- **Visual:** Split screen. Left: a slightly chaotic door scene (queue, clipboards,
  crossed-out paper lists) in desaturated grey. Right: the same door, calm and
  organised, lit in green, guests flowing through.
- **Text:** **“Welcome every guest. Keep every moment moving.”**
  Sub-line: “Event check-in, made effortless.”
- **Motion:** Grey side desaturates and slides away; the green side expands to
  full frame.
- **Transition:** Zoom into the laptop on the desk → dashboard.

### Scene 2 — Set up the event (0:16–0:26)
- **Visual:** Admin portal, Events screen. An event card is created:
  **“The Next Chapter”**, a date, timezone **Asia/Kolkata**. It flips to an
  **ACTIVE** badge with a soft green pulse. A dimmed second event shows why only
  one can be active.
- **Text:** `1. Create the event` · `One active event at a time`
- **Motion:** Form fields type themselves; card lifts into a “spotlight”;
  ACTIVE badge glows.
- **Transition:** Card expands into the Attendees workspace.

### Scene 3 — Build the guest list (0:26–0:38)
- **Visual:** Attendees screen with tabs **Attendees · Dynamic Fields ·
  Configuration · Audit**. Show two inputs merging:
  a) One guest added manually (name + company + registration type).
  b) An Excel file drops into the **Import** zone → a preview panel splits rows
     into **Valid / Existing (skipped) / Invalid** with counts → **Confirm** →
     success summary (imported / skipped / failed).
  Then a few **Dynamic Fields** cards (Dietary preference, T-shirt size) snap into
  the table as new columns.
- **Text:** `2. Build the guest list` · `Manual or bulk Excel import` ·
  `Custom fields per event`
- **Motion:** Rows stream in like a waterfall; valid rows glow green, invalid
  rows tint rose; counters tick up.
- **Transition:** The table folds into a single pass.

### Scene 4 — Shape & send the passes (0:38–0:50)
- **Visual:** Configuration tab. An **Order ID generator** assembles a code
  piece by piece (`TMI` + `-` + `2026` + `-` + `0001`). A toggle flips the pass
  between **QR** and **Barcode**. Then the **Mail** screen: a compose window with a
  personalised template (`Hi {{name}}…`), a quota ring filling, and a campaign
  launching. Envelopes fly out across a stylised map toward guests.
- **Text:** `3. Make every pass unique` · `4. Send passes in one campaign` ·
  `Daily send quota keeps delivery healthy`
- **Motion:** Code characters snap together; QR modules “build” from the centre;
  envelopes arc out and turn into green “sent” ticks.
- **Transition:** One envelope lands on a guest’s phone at the venue door.

### Scene 5 — Scan at the door (0:50–1:04)
- **Visual:** The venue. A guest holds up a phone with the pass; an operator at a
  **counter** scans it with a device. The device flashes **ACCEPTED** green with a
  check. Cut to a second guest: **REJECTED** in rose with a short reason
  (“Duplicate”, “Event inactive”). Keep it fast — two or three scans, like a rhythm.
- **Text:** `5. Scan. Verified in a second.` · `Accepted` / `Rejected + reason`
- **Motion:** Scan-line sweeps across the QR; result card snaps in with a haptic
  bounce; rejected card shakes once, then settles.
- **Transition:** Accepted ticks fly up and become dashboard bars.

### Scene 6 — The live command center (1:04–1:16)
- **Visual:** Dashboard. The event header card, then **five KPI cards** counting up:
  Total Registered, Total Entries, Unique Attendees, **Scan Outcome
  (accepted / rejected)**, **Counters (active / inactive)**. Below: the
  **Counter-wise Breakdown** table (counter, operator, status, accepted entries,
  rejected, last entry) and two live feeds — **Recent Check-ins** and
  **Recent Rejected Scans**. Show one admin tapping a rejected scan and flipping
  it to **ACCEPTED** — the row animates from the red feed to the green feed.
- **Text:** `6. Watch attendance live` · `Every counter, every scan, in real time`
- **Motion:** Numbers count up; bars grow; new feed rows slide in from the top;
  the override row performs a colour-morph red → green.
- **Transition:** Dashboard tiles reorganise into report tabs.

### Scene 7 — Reports, roles & confidence (1:16–1:26)
- **Visual:** Reports screen with six tabs (**Overview · Check-in Entries ·
  Attendee Summary · Counter Summary · Operator Summary · Rejected Attempts**).
  A chart draws itself; an **Export CSV / Excel** button clicks and a tidy
  spreadsheet fans out. Then the **Roles & Users** screen: a permission matrix
  lights up for “Moderator” (only Overview, Attendees, Scan Records), and those
  menu items glow in the sidebar while the rest stay dim.
- **Text:** `7. Turn the day into insight` · `Export in one click` ·
  `The right access for every team`
- **Motion:** Tabs slide; chart lines draw left-to-right; spreadsheet cells fill;
  permission checkboxes tick in a cascade.
- **Transition:** Everything gathers into a single point of light.

### Scene 8 — Close (1:26–1:30)
- **Visual:** Logo on the dark green field, tagline beneath, a faint welcome-desk
  silhouette and a slow drift of glowing particles.
- **Text:** `TickmeIn` · **“Thoughtful event check-in, from hello to handled.”**
  Optional CTA: `Get started`.
- **Motion:** Gentle logo settle with a soft lime glow; fade to black.

---

## 7. Optional “under the hood” scene (for a technical cut only)

If you need a longer/enterprise version, insert after Scene 1 (~8–10s):

- Three nodes — **Admin Portal**, **Counter Devices**, **Backend + DB + Email** —
  connected by flowing data lines.
- A packet travels: pass → device → backend “validated” → dashboard updates.
- Labels: `Secure sign-in (JWT sessions)` · `Role-based access` · `Real-time
  validation` · `Email delivery with quotas`.

Keep it abstract and glowing. No server racks, no code rain.

---

## 8. Screens to mock (use these real elements)

1. **Login** — single sign-in for all admins; email + password; dark card.
2. **Dashboard** — event header card (name, ACTIVE badge, date, timezone,
   event filter, refresh) · 5 KPI stat cards · Counter-wise Breakdown table ·
   Recent Check-ins · Recent Rejected Scans.
3. **Attendees** — tabs (Attendees, Dynamic Fields, Configuration, Audit) ·
   search/filter/sort toolbar · table with **Order ID** and **Scan ID** ·
   pass preview modal (QR/barcode).
4. **Import** — event selector · drag-and-drop `.xlsx/.csv` upload ·
   Valid / Existing / Invalid preview tabs · confirm result.
5. **Mail** — quota & readiness panel · rich compose editor with variables ·
   campaign list with statuses (Draft, Sending, Paused, Completed).
6. **Counters & Devices** — table: counter ID, device ID, operator, event,
   live status, enabled/disabled · activity inspector.
7. **Scan Records** — tabs **All · Accepted · Failed** · inline ACCEPTED/REJECTED
   toggle · filters · export.
8. **Reports** — 6 tabs, charts + tables, CSV/Excel export.
9. **Roles & Users** — roles list, permission matrix, admin accounts.
10. **Events** — active-event spotlight card + events directory.

> Tip: keep on-screen UI readable. If a screen is too dense, zoom into the one
> element the narration is about (e.g. a single KPI card, a single pass).

---

## 9. Visual language (match the real product)

### Colours
| Role | Hex | Use |
|---|---|---|
| Base background | `#060b08` → `#0e1a12` | Page/sidebar gradients, near-black forest green |
| Surface / card | `rgba(255,255,255,0.03–0.06)` | Frosted cards on dark |
| **Primary accent (lime)** | `#9ef587` | Highlights, active nav, success, brand |
| Accent light | `#b9fba5` / `#8df17c` | Gradients and glows |
| Success | `#4ade80` | “Accepted”, positive numbers |
| Danger | `#f43f5e` / `#fb7185` | “Rejected”, errors |
| Warning | `#fbbf24` | Counters/attention |
| Info | `#38bdf8` | Neutral notices |
| Muted text | `#a1a1aa` / `#71717a` | Secondary labels |
| Borders | `rgba(255,255,255,0.07)` | Hairline card edges |

### Style cues
- **Dark, calm, premium.** Lots of negative space, soft green glows.
- **Rounded:** cards ~16–24px, pills/buttons fully rounded, chips ~8–12px.
- **Type:** modern geometric sans (Inter / TikTok Sans feel). Headlines
  semibold with tight tracking; small caps for section labels.
- **Texture:** faint green grid overlay, blurred lime/emerald orbs in corners,
  subtle inset highlights on cards.
- **Icons:** simple line icons (Lucide style) — layout, users, upload, mail,
  monitor, barcode, chart, shield, calendar, compass.
- **Logo:** `public/logo.webp` (lime mark + “TickmeIn” wordmark). Use on dark only.

### Do / Don’t
- ✅ Green = good/verified, rose = rejected/problem. Keep this mapping absolute.
- ✅ Show real micro-copy from the UI (“Pass verified”, “Accepted”, “Rejected”).
- ✅ Let data move (counting numbers, sliding rows) — motion sells “live”.
- ❌ No sci-fi holograms, robots, or neon cyberpunk. It’s an event tool, not a game.
- ❌ Don’t invent features. Stick to the 7-step journey and the 10 screens above.

---

## 10. Motion & transitions

- **Easing:** smooth ease-out for arrivals, ease-in-out for screen moves.
  Nothing bouncy except the scan-result card (one small bounce).
- **Transitions between acts:** match-cut on an object — pass → light streak,
  table → pass, accepted ticks → dashboard bars, dashboard tiles → report tabs.
- **Camera:** slow parallax on UI planes; gentle 2.5D tilt, never fast spins.
- **Micro-interactions:** typing fields, ticking counters, pulsing ACTIVE badge,
  scan-line sweep, glowing cursor.
- **Rhythm:** ~1 idea per 4–6 seconds in the middle; give Scene 5 (scanning) a
  faster beat, then slow down for Scene 6 (watching).

---

## 11. Sample data (use consistently across scenes)

- **Event:** “The Next Chapter” · date shown as a clean date · `Asia/Kolkata`.
- **Registered:** ~1,800 · **Checked in:** 1,284 (progress ~72%).
- **Counters:** 8 active / 8 total.
- **Scan outcome:** e.g. **1,284 accepted / 37 rejected**.
- **Order ID examples:** `TMI-2026-0001`, `TMI-2026-0002`.
- **Guests:** first names only for privacy (Aarav, Meera, Sara, Tarun).
- **Rejection reasons to show:** “Duplicate”, “Invalid code”, “Event inactive”.

---

## 12. Deliverables & specs

- **Primary cut:** 16:9, 1920×1080 (deliver 4K master if possible), 30fps, 60–90s.
  MP4 (H.264) + WebM. Burned-in or separate captions (English).
- **Short cut:** 30s teaser (Scenes 0–1, 4–6, 8 condensed).
- **Loopable hero:** 8–12s silent loop of the dashboard coming alive (for the
  website hero section).
- **Vertical cut (optional):** 9:16 1080×1920 for social.
- **Safe area:** keep key UI 5% inside frame; leave room for captions at the bottom.
- **Audio:** soft ambient bed + subtle UI ticks; no voice-over required.

### Asset checklist
- [ ] Logo (dark background version) + favicon mark
- [ ] Full-frame UI mocks for the 10 screens (or reusable components)
- [ ] Pass visual in both QR and barcode styles
- [ ] Scan result card (accepted / rejected)
- [ ] Icon set (Lucide-style): dashboard, users, upload, mail, devices,
      barcode, chart, shield, calendar, compass
- [ ] Permission-matrix graphic (roles)
- [ ] Closing logo + tagline lockup

---

## 13. Copy bank (all taken from the live product)

**Headlines**
- Welcome every guest. Keep every moment moving.
- From registration to the room.
- Event check-in, made effortless.
- A better check-in starts with a calmer workflow.
- Thoughtful event check-in, from hello to handled.

**Labels / states**
- `ACTIVE` · `INACTIVE` · `Enabled` · `Disabled`
- `Accepted` · `Rejected` · `Pass verified` · `Duplicate` · `Invalid code`
- `Valid` · `Existing (skipped)` · `Invalid`
- `Draft` · `Sending` · `Paused` · `Completed`
- `Export CSV` · `Export Excel` · `Refresh`

**Section names (sidebar)**
- Overview · Attendees · Import Attendees · Mail · Counters & Devices ·
  Scan Records · Reports · Roles & Users · Events

---

## 14. The 10-second summary (for the opening frame)

> TickmeIn takes a guest list and turns it into a warm, fast, error-proof
> welcome — and gives the organiser a live, trustworthy picture of the whole
> event, from the first invitation to the final report.

```

```

---

*Prepared from the TickmeIn Admin Portal codebase. If the animation needs an
engineer’s accuracy on any flow, the seven-step journey and the screen list above
are the source of truth.*
