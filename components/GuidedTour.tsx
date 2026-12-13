"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Compass, X } from "lucide-react";
import { hasAnyPermission, normalizeRoutePath } from "@/lib/permissions";
import type { AdminUser } from "@/lib/types";

interface TourStepDef {
  id: string;
  selector?: string;
  title: string;
  description: string;
  requiredAny?: string[];
}

const TOUR_STEPS_BY_ROUTE: Record<string, TourStepDef[]> = {
  "/dashboard": [
    {
      id: "ov-header",
      selector: '[data-tour="overview-header"]',
      title: "Event Overview",
      description:
        "Filter dashboard metrics by a specific event or refresh live attendance numbers.",
    },
    {
      id: "ov-stats",
      selector: '[data-tour="overview-stats"]',
      title: "Key Metrics",
      description:
        "Track registered attendees, total entries, unique check-ins, scan outcomes, and active counters.",
    },
  ],
  "/attendees": [
    {
      id: "att-event",
      selector: '[data-tour="event-selector"]',
      title: "1. Select Target Event",
      description:
        "Pick any event (active or inactive). Attendee records, custom fields, and settings are scoped to this event.",
    },
    {
      id: "att-tabs",
      selector: '[data-tour="attendee-tabs"]',
      title: "2. Attendee Workspace",
      description:
        "Switch between Attendees, Dynamic Fields, Configuration, and Audit History.",
    },
    {
      id: "att-toolbar",
      selector: '[data-tour="attendee-toolbar"]',
      title: "3. Search, Filter & Archived Records",
      description:
        "Search by Order ID, Scan ID, name, or phone, apply exact field filters, sort columns, or toggle Include Archived.",
      requiredAny: ["attendees:view"],
    },
    {
      id: "att-actions",
      selector: '[data-tour="attendee-actions"]',
      title: "4. Register, Import & Export",
      description:
        "Add attendees (Order ID and Scan ID are system-generated and mapped automatically), bulk import, or download dynamic Excel exports.",
      requiredAny: ["attendees:create", "attendees:import", "attendees:export"],
    },
    {
      id: "att-fields",
      selector: '[data-tour="fields-toolbar"]',
      title: "Manage Dynamic Fields",
      description:
        "Add typed fields, reorder display columns, or archive and restore fields without losing saved values.",
      requiredAny: ["attendees:manage_fields", "attendees:view"],
    },
    {
      id: "att-cfg-order",
      selector: '[data-tour="config-order-id"]',
      title: "Order ID Generator",
      description:
        "Set presets, total length, prefix, and character rules used when the system auto-generates and assigns Order IDs.",
      requiredAny: ["attendees:configure", "attendees:view"],
    },
    {
      id: "att-cfg-format",
      selector: '[data-tour="config-code-format"]',
      title: "Scan Code Format",
      description:
        "Choose the default QR or Barcode format used to render attendee Scan ID passes.",
      requiredAny: ["attendees:configure", "attendees:view"],
    },
    {
      id: "att-cfg-aliases",
      selector: '[data-tour="config-aliases"]',
      title: "Excel Column Aliases",
      description:
        "Define accepted spreadsheet headers for Order ID and Name during imports.",
      requiredAny: ["attendees:configure", "attendees:view"],
    },
    {
      id: "att-audit",
      selector: '[data-tour="audit-toolbar"]',
      title: "Event Activity History",
      description:
        "Review a plain-language log of attendee, field, settings, and import activity. Click View on any row for details.",
      requiredAny: ["attendees:view"],
    },
  ],
  "/import": [
    {
      id: "imp-event",
      selector: '[data-tour="event-selector"]',
      title: "1. Choose Target Event",
      description:
        "Confirm which event will receive the imported attendees.",
    },
    {
      id: "imp-tabs",
      selector: '[data-tour="import-tabs"]',
      title: "2. Upload or Import History",
      description:
        "Upload a new file or review previous imports and row counts.",
    },
    {
      id: "imp-template",
      selector: '[data-tour="import-template"]',
      title: "3. Template & Expected Columns",
      description:
        "Download a pre-formatted .xlsx template matching this event's active fields (Order ID column is optional) or inspect recognized aliases.",
    },
    {
      id: "imp-upload",
      selector: '[data-tour="import-upload"]',
      title: "4. Upload, Map & Confirm",
      description:
        "Drop a .xlsx or UTF-8 .csv file to preview rows, resolve any mapping ambiguity, confirm, and inspect assigned Order IDs.",
    },
  ],
  "/mail": [
    {
      id: "mail-readiness",
      selector: '[data-tour="mail-readiness"]',
      title: "1. Quota & Readiness",
      description:
        "Check daily IST email quota, eligible attendees with email addresses, and SMTP status.",
    },
    {
      id: "mail-tabs",
      selector: '[data-tour="mail-tabs"]',
      title: "2. Campaigns & Compose",
      description:
        "Monitor running or paused campaigns, inspect recipient logs, or compose a new personalized pass email.",
    },
  ],
  "/counters": [
    {
      id: "ctr-toolbar",
      selector: '[data-tour="counters-toolbar"]',
      title: "Provision & Manage Counters",
      description:
        "Search counters, filter by status, and assign each counter to a specific event. Event reassignment requires no active sessions.",
    },
  ],
  "/scans": [
    {
      id: "scn-tabs",
      selector: '[data-tour="scans-tabs"]',
      title: "Scan Outcome Views",
      description:
        "Switch between All Scans, Accepted Check-ins, and Failed Scans.",
    },
    {
      id: "scn-filters",
      selector: '[data-tour="scans-filters"]',
      title: "Filter & Export",
      description:
        "Search by Order ID or operator, filter by event, counter, or date, and export CSV or Excel.",
    },
  ],
  "/reports": [
    {
      id: "rep-tabs",
      selector: '[data-tour="reports-tabs"]',
      title: "Report Categories",
      description:
        "Explore Overview, Check-in Entries, Attendee, Counter, Operator summaries, and Rejected Attempts with CSV/Excel export.",
    },
  ],
  "/account-roles": [
    {
      id: "rol-tabs",
      selector: '[data-tour="roles-tabs"]',
      title: "Roles & Admin Accounts",
      description:
        "Create granular permission roles and assign them to administrator accounts.",
    },
  ],
  "/settings": [
    {
      id: "evt-spotlight",
      selector: '[data-tour="events-spotlight"]',
      title: "Active Event Control",
      description:
        "Only one event can be active for live check-ins at a time. Edit or deactivate it here.",
    },
    {
      id: "evt-table",
      selector: '[data-tour="events-table"]',
      title: "Events Directory",
      description:
        "Create new events, activate one when ready, or jump straight into its Attendees workspace.",
    },
  ],
};

function getSeenKey(admin: AdminUser | null, route: string): string {
  const userKey = admin?.id || admin?.email || "anon";
  return `tickmein_tour_seen_v1:${userKey}:${route}`;
}

export function hasRouteTour(pathname: string): boolean {
  const route = normalizeRoutePath(pathname);
  return Boolean(TOUR_STEPS_BY_ROUTE[route]?.length);
}

export default function GuidedTour({
  pathname,
  admin,
  manualOpenSignal,
}: {
  pathname: string;
  admin: AdminUser | null;
  manualOpenSignal: number;
}) {
  const route = normalizeRoutePath(pathname);
  const [open, setOpen] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [activeSteps, setActiveSteps] = useState<TourStepDef[]>([]);
  const [rect, setRect] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);

  const routeSteps = useMemo(() => TOUR_STEPS_BY_ROUTE[route] ?? [], [route]);

  const resolveVisibleSteps = useCallback(() => {
    if (typeof document === "undefined") return [];
    return routeSteps.filter((step) => {
      if (step.requiredAny && !hasAnyPermission(admin, step.requiredAny)) {
        return false;
      }
      if (!step.selector) return true;
      return Boolean(document.querySelector(step.selector));
    });
  }, [routeSteps, admin]);

  const markSeen = useCallback(() => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(getSeenKey(admin, route), "1");
    } catch {
      // ignore storage failure
    }
  }, [admin, route]);

  const closeTour = useCallback(() => {
    markSeen();
    setOpen(false);
    setRect(null);
  }, [markSeen]);

  // Auto-open once per admin + route on first entry
  useEffect(() => {
    setOpen(false);
    setRect(null);
    if (routeSteps.length === 0 || typeof window === "undefined") return;

    let alreadySeen = false;
    try {
      alreadySeen = localStorage.getItem(getSeenKey(admin, route)) === "1";
    } catch {
      alreadySeen = false;
    }
    if (alreadySeen) return;

    const timer = setTimeout(() => {
      const steps = resolveVisibleSteps();
      if (steps.length > 0) {
        setActiveSteps(steps);
        setStepIdx(0);
        setOpen(true);
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [route, admin, routeSteps.length, resolveVisibleSteps]);

  // Open whenever user clicks the Guide button in header
  useEffect(() => {
    if (manualOpenSignal === 0) return;
    const steps = resolveVisibleSteps();
    if (steps.length > 0) {
      setActiveSteps(steps);
      setStepIdx(0);
      setOpen(true);
    }
  }, [manualOpenSignal, resolveVisibleSteps]);

  const currentStep = activeSteps[stepIdx] ?? null;

  const measureTarget = useCallback(() => {
    if (!open || !currentStep?.selector || typeof document === "undefined") {
      setRect(null);
      return;
    }
    const el = document.querySelector(currentStep.selector) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }, [open, currentStep]);

  useEffect(() => {
    if (!open || !currentStep) return;
    if (currentStep.selector && typeof document !== "undefined") {
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }
    const t = setTimeout(measureTarget, 180);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, currentStep, measureTarget]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeTour();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        if (stepIdx < activeSteps.length - 1) setStepIdx((i) => i + 1);
        else closeTour();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (stepIdx > 0) setStepIdx((i) => i - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, stepIdx, activeSteps.length, closeTour]);

  if (!open || !currentStep || typeof document === "undefined") return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardWidth = Math.min(360, vw - 24);
  const pad = 8;

  let cardStyle: React.CSSProperties;
  if (rect) {
    const spaceBelow = vh - (rect.top + rect.height + pad);
    const spaceAbove = rect.top - pad;
    const estCardHeight = 200;
    const left = Math.max(12, Math.min(rect.left, vw - cardWidth - 12));
    if (spaceBelow >= estCardHeight || spaceBelow >= spaceAbove) {
      cardStyle = {
        position: "fixed",
        top: Math.min(vh - estCardHeight - 12, rect.top + rect.height + 14),
        left,
        width: cardWidth,
      };
    } else {
      cardStyle = {
        position: "fixed",
        top: Math.max(12, rect.top - estCardHeight - 14),
        left,
        width: cardWidth,
      };
    }
  } else {
    cardStyle = {
      position: "fixed",
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: cardWidth,
    };
  }

  const isLast = stepIdx >= activeSteps.length - 1;

  return createPortal(
    <div className="fixed inset-0 z-[95]" role="dialog" aria-modal="true" aria-label="Route guide tour">
      {/* Click outside to dismiss */}
      <div
        className={`fixed inset-0 ${rect ? "bg-transparent" : "bg-black/70 backdrop-blur-[2px]"}`}
        onClick={closeTour}
      />

      {/* Spotlight highlight box */}
      {rect && (
        <div
          className="pointer-events-none fixed rounded-2xl ring-2 ring-[#9ef587] shadow-[0_0_0_9999px_rgba(3,7,5,0.74),0_0_32px_rgba(158,245,135,0.35)] transition-all duration-200"
          style={{
            top: Math.max(4, rect.top - 4),
            left: Math.max(4, rect.left - 4),
            width: rect.width + 8,
            height: rect.height + 8,
          }}
        />
      )}

      {/* Floating Tour Card */}
      <div
        style={cardStyle}
        className="z-[96] rounded-2xl border border-[#9ef587]/30 bg-gradient-to-br from-[#132219]/98 via-[#0c1510]/98 to-[#080d0a]/98 p-5 shadow-[0_24px_65px_rgba(0,0,0,0.9)] backdrop-blur-xl transition-all duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-[#9ef587]/15 text-[#9ef587]">
              <Compass className="h-3.5 w-3.5" />
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9ef587]">
              Step {stepIdx + 1} of {activeSteps.length}
            </span>
          </div>
          <button
            type="button"
            onClick={closeTour}
            className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-white/[0.08] hover:text-white"
            aria-label="Close guide"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="mt-2.5 text-base font-semibold text-white">{currentStep.title}</h3>
        <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
          {currentStep.description}
        </p>

        {/* Step dots + Controls */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/[0.08] pt-3.5">
          <div className="flex items-center gap-1.5">
            {activeSteps.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? "w-5 bg-[#9ef587]" : "w-1.5 bg-white/20 hover:bg-white/40"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 ? (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="btn !px-2.5 !py-1.5 text-xs"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
            ) : (
              <button
                type="button"
                onClick={closeTour}
                className="btn !px-2.5 !py-1.5 text-xs text-zinc-400"
              >
                Skip
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) closeTour();
                else setStepIdx((i) => i + 1);
              }}
              className="btn btn-primary !px-3 !py-1.5 text-xs"
            >
              {isLast ? "Done" : "Next"}
              {!isLast && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
