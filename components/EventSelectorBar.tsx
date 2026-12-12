"use client";

import { useState } from "react";
import Link from "next/link";
import { Calendar, CalendarDays, Globe, RefreshCw, Settings2 } from "lucide-react";
import { useApp } from "./AppProvider";
import { Badge } from "./ui";
import { fmtDate } from "@/lib/format";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";

export default function EventSelectorBar({
  schemaVersion,
  rightSlot,
}: {
  schemaVersion?: number | null;
  rightSlot?: React.ReactNode;
}) {
  const {
    admin,
    events,
    eventsLoading,
    selectedEventId,
    selectedEvent,
    setSelectedEventId,
    refreshEvent,
    eventForbidden,
  } = useApp();

  const canViewEvents = hasPermission(admin, "events:view");
  const canAccessEventsSection = hasAnyPermission(admin, [
    "events:view",
    "events:create",
    "events:update",
    "events:manage",
  ]);

  const [manualEventId, setManualEventId] = useState(selectedEventId || "");

  return (
    <div className="card p-4" data-tour="event-selector">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <CalendarDays className="h-4 w-4 text-[#9ef587]" />
            <span>Target Event</span>
          </div>

          {canViewEvents && !eventForbidden ? (
            <>
              <select
                className="input !w-auto min-w-[220px] text-sm font-medium"
                value={selectedEventId || ""}
                onChange={(e) => setSelectedEventId(e.target.value || null)}
                aria-label="Select Event"
                disabled={eventsLoading && events.length === 0}
              >
                {events.length === 0 ? (
                  <option value="">No events available</option>
                ) : (
                  events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.eventName}
                      {ev.status === "ACTIVE" ? " (Active)" : " (Inactive)"}
                    </option>
                  ))
                )}
              </select>

              <button
                type="button"
                onClick={() => void refreshEvent()}
                className="btn !px-2.5 !py-2 text-xs"
                title="Refresh events list"
                disabled={eventsLoading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${eventsLoading ? "animate-spin" : ""}`} />
              </button>
            </>
          ) : (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (manualEventId.trim()) {
                  setSelectedEventId(manualEventId.trim());
                }
              }}
            >
              <input
                type="text"
                className="input !w-72 font-mono text-xs"
                placeholder="Enter Event UUID..."
                value={manualEventId}
                onChange={(e) => setManualEventId(e.target.value)}
                aria-label="Event UUID"
              />
              <button type="submit" className="btn py-1.5 px-3 text-xs">
                Use Event
              </button>
              <span className="text-xs text-zinc-400">
                (Event listing requires <code className="text-zinc-300">events:view</code>)
              </span>
            </form>
          )}

          {selectedEvent && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge value={selectedEvent.status} />
              {selectedEvent.eventDate && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-300">
                  <Calendar className="h-3 w-3 text-[#9ef587]" />
                  {fmtDate(selectedEvent.eventDate)}
                </span>
              )}
              {selectedEvent.timezone && (
                <span className="hidden items-center gap-1 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs text-zinc-400 sm:inline-flex">
                  <Globe className="h-3 w-3" />
                  {selectedEvent.timezone}
                </span>
              )}
            </div>
          )}

          {typeof schemaVersion === "number" && (
            <span
              className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-[#9ef587]"
              title="Current attendee schema version for this event"
            >
              Schema v{schemaVersion}
            </span>
          )}

          {selectedEvent?.codeFormat && (
            <span
              className="rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300"
              title="Configured attendee Scan ID pass format"
            >
              Pass: {selectedEvent.codeFormat === "QR" ? "QR" : "Barcode"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {rightSlot}
          {canAccessEventsSection && (
            <Link href="/settings" className="btn py-1.5 px-3 text-xs">
              <Settings2 className="h-3.5 w-3.5" />
              Manage Events
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
