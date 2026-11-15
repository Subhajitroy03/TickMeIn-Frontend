"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  CheckCircle,
  Clock,
  Globe,
  Loader2,
  Power,
  RotateCcw,
  Save,
  Tag,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge } from "@/components/ui";
import { fmtDate, fmtTime } from "@/lib/format";
import type { EventStatus } from "@/lib/types";

const TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
];

export default function SettingsPage() {
  const router = useRouter();
  const {
    admin,
    event,
    eventLoading,
    eventError,
    eventNotFound,
    createEvent,
    updateEvent,
    setEventStatus,
    refreshEvent,
    toast,
  } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";

  useEffect(() => {
    if (isModerator) {
      router.replace("/");
    }
  }, [isModerator, router]);

  if (isModerator) {
    return null;
  }

  // Create Event Form State
  const [createName, setCreateName] = useState("");
  const [createDay1, setCreateDay1] = useState("2026-11-20");
  const [createDay2, setCreateDay2] = useState("2026-11-21");
  const [createTz, setCreateTz] = useState("Asia/Kolkata");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Edit Event Form State
  const [editName, setEditName] = useState("");
  const [editDay1, setEditDay1] = useState("");
  const [editDay2, setEditDay2] = useState("");
  const [editTz, setEditTz] = useState("Asia/Kolkata");
  const [updating, setUpdating] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Sync edit form with event when event changes
  useEffect(() => {
    if (event) {
      setEditName(event.eventName);
      setEditDay1(event.day1Date);
      setEditDay2(event.day2Date);
      setEditTz(event.timezone || "Asia/Kolkata");
      setEditError(null);
    }
  }, [event]);

  // Check if form is dirty
  const isDirty =
    Boolean(event) &&
    (editName !== event?.eventName ||
      editDay1 !== event?.day1Date ||
      editDay2 !== event?.day2Date ||
      editTz !== event?.timezone);

  // Handle Discard
  const handleDiscard = () => {
    if (event) {
      setEditName(event.eventName);
      setEditDay1(event.day1Date);
      setEditDay2(event.day2Date);
      setEditTz(event.timezone || "Asia/Kolkata");
      setEditError(null);
    }
  };

  // Handle Create Event
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    const name = createName.trim();
    if (!name) {
      setCreateError("Event name is required.");
      return;
    }
    if (!createDay1 || !createDay2) {
      setCreateError("Both Day 1 and Day 2 dates are required.");
      return;
    }
    if (createDay2 <= createDay1) {
      setCreateError("Day 2 date must be later than Day 1 date.");
      return;
    }

    setCreating(true);
    try {
      await createEvent({
        eventName: name,
        day1Date: createDay1,
        day2Date: createDay2,
        timezone: createTz,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to create event";
      setCreateError(msg);
    } finally {
      setCreating(false);
    }
  };

  // Handle Update Event Details
  const handleUpdateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);

    const name = editName.trim();
    if (!name) {
      setEditError("Event name is required.");
      toast("Event name is required.", "error");
      return;
    }
    if (!editDay1 || !editDay2) {
      setEditError("Both Day 1 and Day 2 dates are required.");
      toast("Both Day 1 and Day 2 dates are required.", "error");
      return;
    }
    if (editDay2 <= editDay1) {
      setEditError("Day 2 date must be later than Day 1 date.");
      toast("Day 2 date must be later than Day 1 date.", "error");
      return;
    }

    setUpdating(true);
    try {
      await updateEvent({
        eventName: name,
        day1Date: editDay1,
        day2Date: editDay2,
        timezone: editTz,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to update event";
      setEditError(msg);
    } finally {
      setUpdating(false);
    }
  };

  // Handle Activate / Deactivate
  const handleStatusToggle = async () => {
    if (!event) return;
    const nextStatus: EventStatus = event.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    setTogglingStatus(true);
    try {
      await setEventStatus(nextStatus);
    } catch {
      // toast is already fired by handleSetEventStatus
    } finally {
      setTogglingStatus(false);
    }
  };

  if (eventLoading && !event && !eventNotFound) {
    return (
      <div className="flex h-96 flex-col items-center justify-center gap-3">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-600" />
        <span className="text-sm font-medium text-slate-500">Loading....</span>
      </div>
    );
  }

  // Case 1: No event created yet (HTTP 404 NOT_FOUND)
  if (eventNotFound) {
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/70 p-5 text-indigo-950">
          <div className="flex items-start gap-3">
            <Calendar className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600" />
            <div>
              <h2 className="text-base font-semibold">No Event Configured</h2>
              <p className="mt-1 text-sm text-indigo-800">
                The database currently does not have an active event record. Create your event to get started with
                check-ins and counter management.
              </p>
            </div>
          </div>
        </div>

        <div className="card p-6">
          <h1 className="text-lg font-semibold text-slate-900">Create Event</h1>
          <p className="mt-1 text-sm text-slate-500">
            Define your two-day event schedule and timezone. New events start in INACTIVE status.
          </p>

          {createError && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>{createError}</span>
            </div>
          )}

          <form onSubmit={handleCreateSubmit} className="mt-6 space-y-4">
            <div>
              <label className="label" htmlFor="create-name">
                Event Name
              </label>
              <input
                id="create-name"
                className="input"
                value={createName}
                onChange={(e) => setCreateName(e.target.value)}
                placeholder="e.g. Annual Summit 2026"
                maxLength={200}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="create-day1">
                  Day 1 Date (YYYY-MM-DD)
                </label>
                <input
                  id="create-day1"
                  type="date"
                  className="input"
                  value={createDay1}
                  onChange={(e) => setCreateDay1(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="label" htmlFor="create-day2">
                  Day 2 Date (YYYY-MM-DD)
                </label>
                <input
                  id="create-day2"
                  type="date"
                  className="input"
                  value={createDay2}
                  onChange={(e) => setCreateDay2(e.target.value)}
                  required
                />
              </div>
            </div>

            <div>
              <label className="label" htmlFor="create-tz">
                Timezone
              </label>
              <select
                id="create-tz"
                className="input"
                value={createTz}
                onChange={(e) => setCreateTz(e.target.value)}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={creating}
                className="btn btn-primary w-full justify-center sm:w-auto"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Event...
                  </>
                ) : (
                  <>
                    <Calendar className="h-4 w-4" />
                    Create Event
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Case 2: General error loading event
  if (eventError && !event) {
    return (
      <div className="mx-auto max-w-2xl rounded-xl border border-red-200 bg-red-50 p-6 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-red-600" />
        <h2 className="mt-2 text-base font-semibold text-red-900">Failed to Load Event</h2>
        <p className="mt-1 text-sm text-red-700">{eventError}</p>
        <button
          onClick={() => refreshEvent()}
          className="btn btn-primary mt-4 inline-flex items-center gap-2"
        >
          <RotateCcw className="h-4 w-4" />
          Retry Connection
        </button>
      </div>
    );
  }

  // Case 3: Event exists
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Status Card */}
      <div className="card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-lg font-semibold text-slate-900">Event Check-In Status</h2>
              {event && <Badge value={event.status} />}
            </div>
            <p className="mt-1.5 text-sm text-slate-500">
              {event?.status === "ACTIVE"
                ? `Check-ins are OPEN. Attendees can check in on Day 1 (${fmtDate(
                    event.day1Date
                  )}) and Day 2 (${fmtDate(event.day2Date)}) in ${event.timezone}.`
                : "Check-ins are CLOSED. All counter scan attempts will be rejected with EVENT_INACTIVE."}
            </p>
          </div>

          <button
            type="button"
            onClick={handleStatusToggle}
            disabled={togglingStatus}
            className={`btn inline-flex items-center gap-2 px-4 py-2 font-medium ${
              event?.status === "ACTIVE"
                ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                : "btn-primary"
            }`}
          >
            {togglingStatus ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Power className="h-4 w-4" />
            )}
            {event?.status === "ACTIVE" ? "Deactivate Event" : "Activate Event"}
          </button>
        </div>
      </div>

      {/* Edit Form */}
      <form onSubmit={handleUpdateSubmit} className="card p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-semibold text-slate-900">Event Settings</h2>
          <p className="mt-1 text-sm text-slate-500">
            Configure the official event name, dates, and timezone. Updates are saved directly to the backend database.
          </p>
        </div>

        {editError && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{editError}</span>
          </div>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="s-name">
              Event Name
            </label>
            <input
              id="s-name"
              className="input"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="e.g. Annual Summit 2026"
              maxLength={200}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="s-start">
              Day 1 Date
            </label>
            <input
              id="s-start"
              type="date"
              className="input"
              value={editDay1}
              onChange={(e) => setEditDay1(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="s-end">
              Day 2 Date
            </label>
            <input
              id="s-end"
              type="date"
              className="input"
              value={editDay2}
              onChange={(e) => setEditDay2(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="label" htmlFor="s-tz">
              Timezone
            </label>
            <select
              id="s-tz"
              className="input"
              value={editTz}
              onChange={(e) => setEditTz(e.target.value)}
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label" htmlFor="s-bc">
              Barcode Format
            </label>
            <select
              id="s-bc"
              className="input cursor-not-allowed bg-slate-50 text-slate-500"
              disabled
              title="Code 128 is the required format for check-in tickets"
              value="CODE_128"
            >
              <option value="CODE_128">CODE_128 (Standard)</option>
            </select>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div className="text-xs text-slate-500">
            {isDirty ? (
              <span className="font-medium text-amber-600">Unsaved changes pending</span>
            ) : (
              <span>All changes saved to backend</span>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              className="btn"
              disabled={!isDirty || updating}
              onClick={handleDiscard}
            >
              <RotateCcw className="h-4 w-4" />
              Discard
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!isDirty || updating}
            >
              {updating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Metadata Card */}
      {event && (
        <div className="card p-6 text-sm text-slate-600">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            System Metadata
          </h3>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="text-xs text-slate-400">Event ID</span>
              <p className="mt-0.5 font-mono text-xs text-slate-700">{event.id}</p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Current Status</span>
              <p className="mt-0.5 font-medium text-slate-800">{event.status}</p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Created At</span>
              <p className="mt-0.5 text-xs text-slate-700">
                {event.createdAt ? fmtTime(event.createdAt) : "—"}
              </p>
            </div>
            <div>
              <span className="text-xs text-slate-400">Last Updated</span>
              <p className="mt-0.5 text-xs text-slate-700">
                {event.updatedAt ? fmtTime(event.updatedAt) : "—"}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
