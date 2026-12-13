# TickmeIn Event Check-in – Admin Portal (`TickmeIn`)

The administration and operations web portal for the **TickmeIn** Event Check-in platform. Built with Next.js App Router, React 19, TypeScript, and Tailwind CSS v4, it connects to the TickmeIn backend REST API to manage event configuration, attendee rosters, scanning counters/devices, real-time check-in logs, and multi-format reporting.

---

## Tech Stack

- **Framework:** Next.js 15 (`^15.5.0`, App Router)
- **UI Library:** React 19 (`^19.1.0`), Tailwind CSS v4 (`^4.1.0`), Lucide Icons (`lucide-react`)
- **Language:** TypeScript (`^5.7.0`)
- **Spreadsheet Processing:** ExcelJS (`exceljs ^4.4.0`) for `.xlsx` template generation and client-side CSV/Excel exports
- **Data Visualization:** Recharts (`recharts ^3.0.0`)

---

## Project Structure

```text
TickmeIn/
├── app/
│   ├── account-roles/page.tsx   # Moderator / account role management (CRUD)
│   ├── attendees/page.tsx       # Attendee directory, CRUD, activity history & Excel export
│   ├── counters/page.tsx        # Counter & device provisioning, status & activity logs
│   ├── import/page.tsx          # Bulk .xlsx attendee import with preview & validation
│   ├── login/page.tsx           # Unified login portal for Admin & Moderator accounts
│   ├── moderators/page.tsx      # Legacy route redirecting to /account-roles
│   ├── reports/page.tsx         # 8-tab reporting suite with filtering & CSV/XLSX export
│   ├── scans/page.tsx           # Live scan attempts log with inline accept/reject review
│   ├── settings/page.tsx        # Multi-event directory, create/edit & active event switching
│   ├── globals.css              # Tailwind setup & custom horizontal table scrollbars
│   ├── layout.tsx               # Root metadata, favicon, AppProvider & AppFrame
│   ├── page.tsx                 # Public TickmeIn landing page
│   └── dashboard/page.tsx       # Overview dashboard (KPIs, counter breakdown & live feeds)
├── components/
│   ├── AppFrame.tsx             # Route guards, role-based URL blocking & navigation loader
│   ├── AppProvider.tsx          # Global auth, event, counter & toast notification context
│   ├── Shell.tsx                # Responsive sidebar, header, branding & role-filtered nav
│   └── ui.tsx                   # Reusable Table, Pagination, Modal, Detail, Badge & Stat UI
├── lib/
│   ├── api.ts                   # Typed REST API client, auth headers & file download helpers
│   ├── auth.ts                  # JWT persistence (localStorage/sessionStorage) & expiry checks
│   ├── export.ts                # CSV/XLSX generation & attendee import template builder
│   ├── format.ts                # Date & timestamp formatting utilities (Asia/Kolkata style)
│   └── types.ts                 # Shared TypeScript interfaces for API payloads & responses
└── public/                      # Public static assets (tickmein-icon.svg, bg.png)
```

---

## Features & Modules

### 1. Unified Authentication & Role-Based Access Control (RBAC)
- **Single Login Entry Point (`/login`):** Both **Event Administrators** (`admin`) and **Moderators** (`moderator`) authenticate through the same login screen (`POST /auth/admin/login`).
- **Session Management (`lib/auth.ts`, `components/AppProvider.tsx`):** Persists JWT tokens and expiration timestamps, clears expired sessions automatically, and handles `401 Unauthorized` responses globally.
- **Strict Route & Sidebar Guards (`components/AppFrame.tsx`, `components/Shell.tsx`):**
  - **Administrators:** Full access to all 8 portal sections.
  - **Moderators:** Restricted strictly to **Overview** (`/dashboard`), **Attendees** (`/attendees`), and **Scan Records** (`/scans`). Sidebar items for other sections are hidden, and direct URL access to restricted routes is blocked.

### 2. Public Landing Page (`/`)
- Introduces TickmeIn's event check-in workflow, attendee management, live event insights, and role-based team access.
- Provides a public entry point with clear sign-in and dashboard links.

### 3. Overview Dashboard (`/dashboard`)
- Powered by `GET /reports/summary` with optional `eventId` filtering and manual refresh:
  - **Event Header Card:** Event name, `ACTIVE`/`INACTIVE` badge, event date, timezone, and event selector.
  - **Key Stat Cards:** Total Registered Attendees, Total Entries, Unique Attendees Checked In, Scan Outcome (`Accepted / Rejected`), and Counters (`Active / Inactive` & total).
  - **Counter-wise Breakdown:** Live operational status, administrative permission (`Enabled`/`Disabled`), accepted entries, unique attendees, rejected scans, and last entry timestamp per counter.
  - **Live Activity Feeds:** Side-by-side tables for **Recent Check-in Activity** and **Recent Invalid Scan Attempts** with quick navigation to Scan Records.

### 4. Attendees Management (`/attendees`)
- **Search, Filter & Sort:** Search by Order ID / Barcode, Name, or Phone; filter by Registration Type (`Volunteer`, `ISA Member`, `Delegate`, `Sponsors`); and sort by registration date, name, or Order ID.
- **Attendee CRUD:** Create new attendees, edit profiles (name, company, contact number, email, registration type, meal preference), and delete records without check-in history.
- **Attendee Activity Modal:** Inspect individual attendee profiles alongside tabbed **Check-in Entries** and **Rejected Scan Attempts** (`GET /admin/attendees/:id/activity`).
- **Convert to Excel:** One-click export button calling `GET /admin/export/attendees` to download an `.xlsx` workbook containing all attendee records and entry statistics.

### 5. Bulk Excel Import (`/import`)
- **Template Download:** Generates a formatted `tickmein-attendee-template.xlsx` sample file directly in the browser (`lib/export.ts`).
- **Two-Stage Import Pipeline:**
  1. **Upload & Preview (`POST /admin/attendees/import/preview`):** Validates `.xlsx` files (up to 5 MB) and categorizes records into **Valid**, **Existing (Skipped)**, and **Invalid** tabs before committing.
  2. **Confirm & Import (`POST /admin/attendees/import/confirm`):** Commits validated rows and displays imported, skipped, and failed counts.

### 6. Counters & Devices (`/counters`)
- **Counter Provisioning:** Create and edit scanning counters paired with physical device IDs, login credentials, assigned operators, and multi-session settings.
- **Operational Controls:** Filter by live status or administrative state, toggle counters Enabled/Disabled, and reset counter passwords.
- **Counter Activity Inspector:** Modal displaying Overview, Sessions, Check-in Entries, and Scan Attempts (`GET /admin/counters/:id/activity`).

### 7. Scan Records (`/scans`)
- **Unified Attempt Tracking (`GET /reports/attempts`):**
  - **All Scans:** Complete audit trail of accepted and rejected scans.
  - **Accepted Check-ins (`result=ACCEPTED`):** Filtered view of permitted scans.
  - **Failed Scans (`result=REJECTED`):** Rejected, duplicate, or invalid scan attempts with rejection reasons.
- **Manual Review Override:** Admins and moderators can toggle any scan's result inline between `ACCEPTED` and `REJECTED` (`PATCH /reports/attempts/:id/status`), automatically moving records between tabs.
- **Filtering & Export:** Filter by event, Order ID/Barcode, operator, counter, and date range; inspect full details in a modal; export filtered views as CSV or Excel.

### 8. Reports & Analytics (`/reports`)
- **6 Specialized Report Tabs:**
  - `Overview` (KPI summary, attempt breakdown by status, device status & counter-wise table)
  - `Check-in Entries` (`GET /reports/entries` — Scanned Time, Order ID, Attendee Name & Company, Contact Info, Event, Reg Type, Counter/Device, Operator, and Status)
  - `Attendee Summary` (`GET /reports/consolidated`)
  - `Counter Summary` (`GET /reports/counters`)
  - `Operator Summary` (`GET /reports/operators`)
  - `Rejected Attempts` (`GET /reports/attempts?result=REJECTED`)
- **Event Filtering & Exports:** Scope any report tab by specific event (`eventId`) and export filtered views as CSV or Excel.

### 9. Account Roles (`/account-roles`) & Events (`/settings`)
- **Account Roles:** Admin-only CRUD management for moderator portal accounts (search, copy identifier, create, update credentials, delete). Legacy `/moderators` URLs automatically redirect to `/account-roles`.
- **Event Management (`/settings`):** List all events (`GET /admin/events`), create new events (`POST /admin/events`), edit details (`PUT /admin/events/:id`), view event details (`GET /admin/events/:id`), and activate or deactivate events (`PATCH /admin/events/:id/status`) with single active event enforcement.

---

## Getting Started

### Prerequisites
- Node.js 18+ (or 20+ recommended)
- Running instance of the TickmeIn backend API

### Environment Configuration
Create or update `.env.local` in the project root:

```env
# Backend API Base URL (do not include a trailing slash)
NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
```

> If `NEXT_PUBLIC_API_BASE_URL` is not set, `lib/api.ts` defaults to `http://localhost:3000/api/v1`.

### Installation & Development

```bash
# Install dependencies
npm install

# Run development server (http://localhost:3000)
npm run dev
```

### Verification & Production Build

```bash
# TypeScript type checking
npm run typecheck

# Build for production
npm run build

# Start production server
npm run start
```
