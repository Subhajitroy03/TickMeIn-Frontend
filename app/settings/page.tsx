"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Globe,
  Loader2,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Users,
} from "lucide-react";
import AccessDenied from "@/components/AccessDenied";
import { useApp } from "@/components/AppProvider";
import { Badge, BrandLoader, Detail, Modal, Table } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import { hasAnyPermission, hasPermission } from "@/lib/permissions";
import * as api from "@/lib/api";
import type { ApiEvent, EventStatus } from "@/lib/types";

const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Bangkok",
  "Asia/Colombo",
  "Asia/Dhaka",
  "Asia/Kathmandu",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "UTC",
];

function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export default function EventsPage() {
  const router = useRouter();
  const {
    admin,
    events,
    eventsLoading,
    event: activeEvent,
    setSelectedEventId,
    eventLoading,
    eventError,
    eventForbidden,
    refreshEvent,
    createEvent,
    updateEvent,
    setEventStatus,
    toast,
  } = useApp();

  const canView = hasPermission(admin, "events:view");
  const canCreate = hasPermission(admin, "events:create");
  const canUpdate = hasPermission(admin, "events:update");
  const canManage = hasPermission(admin, "events:manage");
  const canAccessAttendees = hasAnyPermission(admin, [
    "attendees:view",
    "attendees:create",
    "attendees:update",
    "attendees:restore",
    "attendees:delete",
    "attendees:configure",
    "attendees:manage_fields",
    "attendees:generate_ids",
    "attendees:export",
  ]);

  // Create Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [createDate, setCreateDate] = useState(getTodayDateString);
  const [createTz, setCreateTz] = useState("Asia/Kolkata");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Modal state
  const [editingEvent, setEditingEvent] = useState<ApiEvent | null>(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editTz, setEditTz] = useState("Asia/Kolkata");
  const [updating, setUpdating] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Details Modal state
  const [inspectEvent, setInspectEvent] = useState<ApiEvent | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Per-row status toggle loading
  const [togglingId, setTogglingId] = useState<string | null>(null);

  if (eventForbidden) {
    return (
      <AccessDenied
        sectionName="Events"
        message={eventError || undefined}
      />
    );
  }

  const openCreateModal = () => {
    setCreateName("");
    setCreateDate(getTodayDateString());
    setCreateTz("Asia/Kolkata");
    setCreateError(null);
    setCreateOpen(true);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const name = createName.trim();
    if (!name) {
      setCreateError("Event name is required.");
      return;
    }
    if (!createDate) {
      setCreateError("Event date is required.");
      return;
    }

    setCreating(true);
    try {
      await createEvent({
        eventName: name,
        eventDate: createDate,
        timezone: createTz.trim() || "Asia/Kolkata",
      });
      setCreateOpen(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create event";
      setCreateError(msg);
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (ev: ApiEvent) => {
    setEditingEvent(ev);
    setEditName(ev.eventName);
    setEditDate(ev.eventDate || "");
    setEditTz(ev.timezone || "Asia/Kolkata");
    setEditError(null);
  };

  const isEditDirty =
    Boolean(editingEvent) &&
    (editName.trim() !== (editingEvent?.eventName || "") ||
      editDate !== (editingEvent?.eventDate || "") ||
      editTz.trim() !== (editingEvent?.timezone || "Asia/Kolkata"));

  const handleUpdateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingEvent) return;
    setEditError(null);

    const trimmedName = editName.trim();
    if (!trimmedName) {
      setEditError("Event name is required.");
      return;
    }
    if (!editDate) {
      setEditError("Event date is required.");
      return;
    }

    const payload: { eventName?: string; eventDate?: string; timezone?: string } = {};
    if (trimmedName !== editingEvent.eventName) payload.eventName = trimmedName;
    if (editDate !== editingEvent.eventDate) payload.eventDate = editDate;
    if (editTz.trim() !== (editingEvent.timezone || "Asia/Kolkata")) {
      payload.timezone = editTz.trim();
    }

    if (Object.keys(payload).length === 0) {
      setEditingEvent(null);
      return;
    }

    setUpdating(true);
    try {
      await updateEvent(editingEvent.id, payload);
      setEditingEvent(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update event";
      setEditError(msg);
    } finally {
      setUpdating(false);
    }
  };

  const handleInspect = async (ev: ApiEvent) => {
    setInspectEvent(ev);
    setInspectLoading(true);
    try {
      const fresh = await api.getEvent(ev.id);
      setInspectEvent(fresh);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to fetch event details";
      toast(msg, "error");
    } finally {
      setInspectLoading(false);
    }
  };

  const handleToggleStatus = async (ev: ApiEvent) => {
    const nextStatus: EventStatus = ev.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setTogglingId(ev.id);
    try {
      await setEventStatus(ev.id, nextStatus);
    } catch {
      // toast handled by AppProvider
    } finally {
      setTogglingId(null);
    }
  };

  const timezoneOptionsFor = (currentTz: string) =>
    currentTz && !TIMEZONES.includes(currentTz) ? [currentTz, ...TIMEZONES] : TIMEZONES;

  return (
    <div className="space-y-6">
      {/* Active Event Spotlight */}
      {canView ? (
        <div
          data-tour="events-spotlight"
          className={`card p-6 ${
            activeEvent ? "border-[#9ef587]/25" : "border-amber-400/20"
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Active Check-In Event
                </span>
                <Badge value={activeEvent ? "ACTIVE" : "INACTIVE"} />
              </div>

              {activeEvent ? (
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-xl font-bold text-white">{activeEvent.eventName}</h2>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-200">
                    <Calendar className="h-3.5 w-3.5 text-[#9ef587]" />
                    {fmtDate(activeEvent.eventDate)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-zinc-300">
                    <Globe className="h-3.5 w-3.5 text-zinc-400" />
                    {activeEvent.timezone}
                  </span>
                </div>
              ) : (
                <h2 className="text-lg font-semibold text-amber-200">
                  No event currently active
                </h2>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeEvent ? (
                <>
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => openEditModal(activeEvent)}
                      className="btn text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Active
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(activeEvent)}
                      disabled={togglingId === activeEvent.id}
                      className="btn text-xs border-rose-500/30 bg-rose-500/15 text-rose-200 hover:border-rose-400/50 hover:bg-rose-500/25 hover:text-white"
                    >
                      {togglingId === activeEvent.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Power className="h-3.5 w-3.5" />
                      )}
                      Deactivate
                    </button>
                  )}
                </>
              ) : (
                canCreate && (
                  <button
                    type="button"
                    onClick={openCreateModal}
                    className="btn btn-primary text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Event
                  </button>
                )
              )}
            </div>
          </div>
        </div>
      ) : (
        canCreate && (
          <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="text-xs text-zinc-400">
              Event creation is available for your role.
            </div>
            <button
              type="button"
              onClick={openCreateModal}
              className="btn btn-primary text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Event
            </button>
          </div>
        )
      )}

      {/* Restricted / Error State */}
      {!canView ? (
        <AccessDenied
          sectionName="Events Directory"
          message="Viewing the events list requires the events:view permission."
          showFallbackAction={!canCreate}
        />
      ) : (
        <>
          {eventError && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-4 text-sm text-rose-200">
              <div className="flex items-center gap-2.5">
                <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
                <span>{eventError}</span>
              </div>
              <button
                type="button"
                onClick={() => refreshEvent()}
                className="btn text-xs py-1 px-3"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          )}

          {/* Events Directory Table */}
          <div className="card overflow-hidden" data-tour="events-table">
            <Table
              loading={(eventLoading || eventsLoading) && events.length === 0}
              rows={events}
              rowKey={(ev) => ev.id}
              searchPlaceholder="Search events..."
              empty="No events created yet. Create your first event to start accepting check-ins."
              headerTitle={
                <div className="flex items-center gap-2.5">
                  <CalendarCheck2 className="h-4 w-4 text-[#9ef587]" />
                  <h3 className="text-base font-semibold text-white">All Events</h3>
                  <span className="rounded-lg border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-xs font-medium text-zinc-300 tabular-nums">
                    {events.length}
                  </span>
                </div>
              }
              headerAction={
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => refreshEvent()}
                    disabled={eventLoading || eventsLoading}
                    className="btn py-1.5 px-3 text-xs"
                    title="Refresh events list"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${
                        eventLoading || eventsLoading ? "animate-spin" : ""
                      }`}
                    />
                    Refresh
                  </button>
                  {canCreate && (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="btn btn-primary py-1.5 px-3.5 text-xs"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Create Event
                    </button>
                  )}
                </div>
              }
              cols={[
                {
                  header: "Event Name",
                  filterValue: (ev) => ev.eventName,
                  sortValue: (ev) => ev.eventName,
                  cell: (ev) => (
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          ev.status === "ACTIVE"
                            ? "bg-[#9ef587] shadow-[0_0_10px_#9ef587]"
                            : "bg-zinc-600"
                        }`}
                      />
                      <span className="font-semibold text-zinc-100">{ev.eventName}</span>
                    </div>
                  ),
                },
                {
                  header: "Event Date",
                  sortValue: (ev) => ev.eventDate || "",
                  filterValue: (ev) => fmtDate(ev.eventDate),
                  cell: (ev) => (
                    <span className="text-xs font-medium text-zinc-200 tabular-nums">
                      {fmtDate(ev.eventDate)}
                    </span>
                  ),
                },
                {
                  header: "Timezone",
                  cell: (ev) => (
                    <span className="font-mono text-xs text-zinc-300">
                      {ev.timezone || "Asia/Kolkata"}
                    </span>
                  ),
                },
                {
                  header: "Status",
                  cell: (ev) => <Badge value={ev.status} />,
                },
                {
                  header: "Created",
                  cell: (ev) => (
                    <span className="text-xs text-zinc-400">
                      {ev.createdAt ? fmtTime(ev.createdAt) : "—"}
                    </span>
                  ),
                },
                {
                  header: "Actions",
                  cell: (ev) => {
                    const isActive = ev.status === "ACTIVE";
                    const isBusy = togglingId === ev.id;
                    return (
                      <div className="flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(ev)}
                            disabled={isBusy}
                            className={`btn py-1 px-2.5 text-xs font-medium ${
                              isActive
                                ? "border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                                : "border-emerald-400/25 bg-emerald-500/15 text-[#9ef587] hover:bg-emerald-500/25"
                            }`}
                            title={
                              isActive
                                ? "Deactivate event"
                                : "Activate event (automatically deactivates any currently active event)"
                            }
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : isActive ? (
                              <Power className="h-3.5 w-3.5" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            {isActive ? "Deactivate" : "Activate"}
                          </button>
                        )}

                        {canAccessAttendees && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEventId(ev.id);
                              router.push("/attendees");
                            }}
                            className="btn py-1 px-2.5 text-xs"
                            title="Open event attendee setup and directory"
                          >
                            <Users className="h-3.5 w-3.5 text-[#9ef587]" />
                            Attendees
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleInspect(ev)}
                          className="btn py-1 px-2.5 text-xs"
                          title="View event details"
                        >
                          Details
                        </button>

                        {canUpdate && (
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            className="btn py-1 px-2 text-xs"
                            aria-label={`Edit ${ev.eventName}`}
                            title="Edit event"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  },
                },
              ]}
            />
          </div>
        </>
      )}

      {/* Create Event Modal */}
      {createOpen && (
        <Modal
          title="Create New Event"
          onClose={() => {
            if (!creating) setCreateOpen(false);
          }}
        >
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3.5 py-2.5 text-xs text-zinc-300">
              New events start as <span className="font-semibold text-white">INACTIVE</span>. Activate it from the list when ready to accept scans.
            </div>

            {createError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{createError}</span>
              </div>
            )}

            <div>
              <label className="label" htmlFor="c-ev-name">
                Event Name *
              </label>
              <input
                id="c-ev-name"
                className="input"
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="e.g. Product Launch 2026"
                maxLength={200}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="c-ev-date">
                  Event Date *
                </label>
                <input
                  id="c-ev-date"
                  type="date"
                  className="input"
                  value={createDate}
                  onChange={(e) => setCreateDate(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="c-ev-tz">
                  Timezone
                </label>
                <select
                  id="c-ev-tz"
                  className="input"
                  value={createTz}
                  onChange={(e) => setCreateTz(e.target.value)}
                >
                  {timezoneOptionsFor(createTz).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={creating}
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="h-4 w-4" />
                    Create Event
                  </>
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Event Modal */}
      {editingEvent && (
        <Modal
          title={`Edit Event · ${editingEvent.eventName}`}
          onClose={() => {
            if (!updating) setEditingEvent(null);
          }}
        >
          <form onSubmit={handleUpdateSubmit} className="space-y-4">
            {editError && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3 text-sm text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>{editError}</span>
              </div>
            )}

            <div>
              <label className="label" htmlFor="e-ev-name">
                Event Name *
              </label>
              <input
                id="e-ev-name"
                className="input"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={200}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="e-ev-date">
                  Event Date *
                </label>
                <input
                  id="e-ev-date"
                  type="date"
                  className="input"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="e-ev-tz">
                  Timezone
                </label>
                <select
                  id="e-ev-tz"
                  className="input"
                  value={editTz}
                  onChange={(e) => setEditTz(e.target.value)}
                >
                  {timezoneOptionsFor(editTz).map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-white/[0.08] pt-4">
              <button
                type="button"
                className="btn"
                disabled={updating}
                onClick={() => setEditingEvent(null)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={updating || !isEditDirty}
              >
                {updating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Changes"
                )}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Event Details Modal */}
      {inspectEvent && (
        <Modal
          title={inspectEvent.eventName}
          onClose={() => setInspectEvent(null)}
        >
          {inspectLoading ? (
            <BrandLoader compact label="Refreshing event details..." />
          ) : (
            <div className="space-y-4">
              <Detail
                rows={[
                  ["Event Name", inspectEvent.eventName],
                  ["Status", <Badge key="st" value={inspectEvent.status} />],
                  ["Event Date", fmtDate(inspectEvent.eventDate)],
                  ["Timezone", <span key="tz" className="font-mono text-xs">{inspectEvent.timezone}</span>],
                  ["Event UUID", <span key="id" className="font-mono text-xs text-zinc-400 break-all">{inspectEvent.id}</span>],
                  ["Created At", inspectEvent.createdAt ? fmtTime(inspectEvent.createdAt) : "—"],
                  ["Last Updated", inspectEvent.updatedAt ? fmtTime(inspectEvent.updatedAt) : "—"],
                ]}
              />

              {(canUpdate || canManage) && (
                <div className="flex justify-end gap-2 border-t border-white/[0.08] pt-3">
                  {canUpdate && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = inspectEvent;
                        setInspectEvent(null);
                        openEditModal(target);
                      }}
                      className="btn text-xs"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit Event
                    </button>
                  )}
                  {canManage && (
                    <button
                      type="button"
                      onClick={async () => {
                        const target = inspectEvent;
                        await handleToggleStatus(target);
                        setInspectEvent(null);
                      }}
                      disabled={togglingId === inspectEvent.id}
                      className={`btn text-xs ${
                        inspectEvent.status === "ACTIVE"
                          ? "border-rose-500/25 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
                          : "btn-primary"
                      }`}
                    >
                      {inspectEvent.status === "ACTIVE" ? "Deactivate" : "Activate Event"}
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
