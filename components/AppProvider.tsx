"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import type {
  AdminUser,
  ApiCounter,
  ApiEvent,
  CounterPagination,
  CounterSummary,
  CreateCounterInput,
  CreateEventInput,
  EventSettings,
  EventStatus,
  ListCountersParams,
  ListCountersResponse,
  UpdateCounterInput,
  UpdateEventInput,
} from "@/lib/types";
import {
  clearStoredAuth,
  getStoredAdmin,
  getStoredRawAdmin,
  getStoredToken,
  onUnauthorized,
  setStoredAuth,
  updateStoredAdmin,
} from "@/lib/auth";
import { hasPermission, hasRbacProfileShape, normalizeAdminProfile } from "@/lib/permissions";
import * as api from "@/lib/api";

type Kind = "success" | "error" | "info";

const SELECTED_EVENT_KEY = "tickmein_selected_event_id";

function getStoredSelectedEventId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return sessionStorage.getItem(SELECTED_EVENT_KEY);
  } catch {
    return null;
  }
}

function setStoredSelectedEventId(id: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (id) sessionStorage.setItem(SELECTED_EVENT_KEY, id);
    else sessionStorage.removeItem(SELECTED_EVENT_KEY);
  } catch {
    // ignore storage errors
  }
}

interface Ctx {
  // Events
  events: ApiEvent[];
  eventsLoading: boolean;
  event: ApiEvent | null;
  selectedEventId: string | null;
  selectedEvent: ApiEvent | null;
  setSelectedEventId: (id: string | null) => void;
  eventLoading: boolean;
  eventError: string | null;
  eventForbidden: boolean;
  refreshEvent: () => Promise<ApiEvent | null>;
  refreshEvents: () => Promise<ApiEvent[]>;
  createEvent: (payload: CreateEventInput) => Promise<ApiEvent>;
  updateEvent: (id: string, payload: UpdateEventInput) => Promise<ApiEvent>;
  setEventStatus: (id: string, status: EventStatus) => Promise<ApiEvent>;
  settings: EventSettings;

  // Real Counters
  counters: ApiCounter[];
  counterSummary: CounterSummary | null;
  counterPagination: CounterPagination | null;
  countersLoading: boolean;
  countersError: string | null;
  countersForbidden: boolean;
  fetchCounters: (params?: ListCountersParams) => Promise<ListCountersResponse | null>;
  createCounter: (payload: CreateCounterInput) => Promise<ApiCounter>;
  updateCounter: (id: string, payload: UpdateCounterInput) => Promise<ApiCounter>;
  setCounterStatus: (id: string, isEnabled: boolean) => Promise<ApiCounter>;
  resetCounterPassword: (id: string, password: string) => Promise<void>;

  // Total Attendees Count
  totalAttendees: number;
  refreshTotalAttendees: (eventIdOverride?: string) => Promise<number>;

  // Feedback & Toasts
  toast: (msg: string, kind?: Kind) => void;

  // Authentication
  admin: AdminUser | null;
  isAuthenticated: boolean;
  authReady: boolean;
  login: (token: string, expiresAt: string, admin: AdminUser) => void;
  refreshProfile: () => Promise<AdminUser | null>;
  logout: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppProvider missing");
  return c;
};

export default function AppProvider({ children }: { children: ReactNode }) {
  // Events state
  const [events, setEvents] = useState<ApiEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [selectedEventId, setSelectedEventIdState] = useState<string | null>(() =>
    getStoredSelectedEventId()
  );
  const [eventLoading, setEventLoading] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [eventForbidden, setEventForbidden] = useState(false);

  const setSelectedEventId = useCallback((id: string | null) => {
    const trimmed = id && id.trim() ? id.trim() : null;
    setSelectedEventIdState(trimmed);
    setStoredSelectedEventId(trimmed);
  }, []);

  const selectedEvent =
    events.find((ev) => ev.id === selectedEventId) ??
    (event && event.id === selectedEventId ? event : null);

  // Counters state (real API)
  const [counters, setCounters] = useState<ApiCounter[]>([]);

  // Total Attendees Count
  const [totalAttendees, setTotalAttendees] = useState(0);

  const refreshTotalAttendees = useCallback(
    async (eventIdOverride?: string): Promise<number> => {
      const targetId = eventIdOverride ?? selectedEventId ?? event?.id;
      if (!targetId) {
        setTotalAttendees(0);
        return 0;
      }
      try {
        const res = await api.listEventAttendees(targetId, { page: 1, pageSize: 1 });
        setTotalAttendees(res.pagination.total);
        return res.pagination.total;
      } catch {
        return 0;
      }
    },
    [selectedEventId, event?.id]
  );
  const [counterSummary, setCounterSummary] = useState<CounterSummary | null>(null);
  const [counterPagination, setCounterPagination] = useState<CounterPagination | null>(null);
  const [countersLoading, setCountersLoading] = useState(false);
  const [countersError, setCountersError] = useState<string | null>(null);
  const [countersForbidden, setCountersForbidden] = useState(false);

  // Auth & UI state
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: Kind }[]>([]);
  const [admin, setAdmin] = useState<AdminUser | null>(() => getStoredAdmin());
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => Boolean(getStoredToken()));
  const [authReady, setAuthReady] = useState(false);

  const toast = useCallback((msg: string, kind: Kind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  // Event Handlers
  const reconcileSelectedEvent = useCallback(
    (list: ApiEvent[], activeEv: ApiEvent | null) => {
      setSelectedEventIdState((prev) => {
        const current = prev || getStoredSelectedEventId();
        if (current && list.some((e) => e.id === current)) {
          setStoredSelectedEventId(current);
          return current;
        }
        const fallback = activeEv?.id || list[0]?.id || null;
        setStoredSelectedEventId(fallback);
        return fallback;
      });
    },
    []
  );

  const refreshEvents = useCallback(async (): Promise<ApiEvent[]> => {
    setEventsLoading(true);
    try {
      const list = await api.listEvents();
      setEvents(list);
      reconcileSelectedEvent(list, event);
      return list;
    } catch {
      return [];
    } finally {
      setEventsLoading(false);
    }
  }, [event, reconcileSelectedEvent]);

  const refreshEvent = useCallback(async (): Promise<ApiEvent | null> => {
    setEventLoading(true);
    setEventsLoading(true);
    setEventError(null);
    setEventForbidden(false);
    try {
      const [activeEvent, list] = await Promise.all([
        api.getActiveEvent(),
        api.listEvents(),
      ]);
      setEvent(activeEvent);
      setEvents(list);
      reconcileSelectedEvent(list, activeEvent);
      return activeEvent;
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 403) {
        setEventForbidden(true);
        setEvent(null);
        setEvents([]);
      }
      const msg = err instanceof Error ? err.message : "Failed to load events";
      setEventError(msg);
      return null;
    } finally {
      setEventLoading(false);
      setEventsLoading(false);
    }
  }, [reconcileSelectedEvent]);

  const handleCreateEvent = useCallback(
    async (payload: CreateEventInput): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.createEvent(payload);
        setEventError(null);
        await refreshEvents();
        toast(res.message || "Event created (inactive)", "success");
        return res.event;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to create event";
        toast(msg, "error");
        throw err;
      } finally {
        setEventLoading(false);
      }
    },
    [refreshEvents, toast]
  );

  const handleUpdateEvent = useCallback(
    async (id: string, payload: UpdateEventInput): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.updateEvent(id, payload);
        setEventError(null);
        setEvents((prev) => prev.map((ev) => (ev.id === id ? res.event : ev)));
        setEvent((prev) => (prev && prev.id === id ? res.event : prev));
        toast(res.message || "Event updated successfully", "success");
        return res.event;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to update event";
        toast(msg, "error");
        throw err;
      } finally {
        setEventLoading(false);
      }
    },
    [toast]
  );

  const handleSetEventStatus = useCallback(
    async (id: string, status: EventStatus): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.setEventStatus(id, status);
        setEventError(null);
        await refreshEvent();
        toast(
          res.message || (status === "ACTIVE" ? "Event activated" : "Event deactivated"),
          "success"
        );
        return res.event;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to update event status";
        toast(msg, "error");
        throw err;
      } finally {
        setEventLoading(false);
      }
    },
    [refreshEvent, toast]
  );

  // Counter Handlers
  const fetchCounters = useCallback(
    async (params: ListCountersParams = {}): Promise<ListCountersResponse | null> => {
      setCountersLoading(true);
      setCountersError(null);
      setCountersForbidden(false);
      try {
        const data = await api.listCounters(params);
        setCounters(data.items);
        setCounterSummary(data.summary);
        setCounterPagination(data.pagination);
        return data;
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 403) {
          setCountersForbidden(true);
          setCounters([]);
          setCounterSummary(null);
          setCounterPagination(null);
        }
        const msg = err instanceof Error ? err.message : "Failed to load counters";
        setCountersError(msg);
        return null;
      } finally {
        setCountersLoading(false);
      }
    },
    []
  );

  const handleCreateCounter = useCallback(
    async (payload: CreateCounterInput): Promise<ApiCounter> => {
      setCountersLoading(true);
      try {
        const res = await api.createCounter(payload);
        toast(res.message || "Counter created successfully", "success");
        await fetchCounters();
        return res.counter;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to create counter";
        toast(msg, "error");
        throw err;
      } finally {
        setCountersLoading(false);
      }
    },
    [fetchCounters, toast]
  );

  const handleUpdateCounter = useCallback(
    async (id: string, payload: UpdateCounterInput): Promise<ApiCounter> => {
      setCountersLoading(true);
      try {
        const res = await api.updateCounter(id, payload);
        toast(res.message || "Counter updated successfully", "success");
        await fetchCounters();
        return res.counter;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to update counter";
        toast(msg, "error");
        throw err;
      } finally {
        setCountersLoading(false);
      }
    },
    [fetchCounters, toast]
  );

  const handleSetCounterStatus = useCallback(
    async (id: string, isEnabled: boolean): Promise<ApiCounter> => {
      setCountersLoading(true);
      try {
        const res = await api.setCounterStatus(id, isEnabled);
        toast(res.message || (isEnabled ? "Counter enabled" : "Counter disabled and active sessions revoked"), "success");
        await fetchCounters();
        return res.counter;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to update counter status";
        toast(msg, "error");
        throw err;
      } finally {
        setCountersLoading(false);
      }
    },
    [fetchCounters, toast]
  );

  const handleResetCounterPassword = useCallback(
    async (id: string, password: string): Promise<void> => {
      try {
        const res = await api.resetCounterPassword(id, password);
        toast(res.message || "Counter password reset; active sessions revoked", "success");
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to reset password";
        toast(msg, "error");
        throw err;
      }
    },
    [toast]
  );

  const syncAuthorizedContextData = useCallback(
    (profile: AdminUser | null) => {
      if (!profile) return;

      if (hasPermission(profile, "events:view")) {
        void refreshEvent();
      } else {
        setEvent(null);
        setEvents([]);
        setEventError(null);
        setEventForbidden(false);
      }

      if (hasPermission(profile, "counters:view")) {
        void fetchCounters();
      } else {
        setCounters([]);
        setCounterSummary(null);
        setCounterPagination(null);
        setCountersError(null);
        setCountersForbidden(false);
      }

      if (hasPermission(profile, "attendees:view")) {
        void refreshTotalAttendees();
      } else {
        setTotalAttendees(0);
      }
    },
    [fetchCounters, refreshEvent, refreshTotalAttendees]
  );

  // Auth Handlers
  const logout = useCallback(() => {
    clearStoredAuth();
    setStoredSelectedEventId(null);
    setIsAuthenticated(false);
    setAdmin(null);
    setEvent(null);
    setEvents([]);
    setSelectedEventIdState(null);
    setEventError(null);
    setEventForbidden(false);
    setCounters([]);
    setCounterSummary(null);
    setCounterPagination(null);
    setCountersError(null);
    setCountersForbidden(false);
    setTotalAttendees(0);
  }, []);

  const refreshProfile = useCallback(async (): Promise<AdminUser | null> => {
    try {
      const profile = await api.getAdminProfile();
      updateStoredAdmin(profile);
      setAdmin(profile);
      setIsAuthenticated(true);
      syncAuthorizedContextData(profile);
      return profile;
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 401) {
        logout();
      }
      return null;
    }
  }, [logout, syncAuthorizedContextData]);

  const login = useCallback(
    (token: string, expiresAt: string, adminUser: AdminUser) => {
      const normalized = normalizeAdminProfile(adminUser) || adminUser;
      setStoredAuth(token, expiresAt, normalized);
      setAdmin(normalized);
      setIsAuthenticated(true);
      syncAuthorizedContextData(normalized);
    },
    [syncAuthorizedContextData]
  );

  // Initial Auth & Session check
  useEffect(() => {
    const unsub = onUnauthorized(() => {
      setIsAuthenticated(false);
      setAdmin(null);
      toast("Session expired. Please sign in again.", "info");
    });

    const initAuth = async () => {
      const token = getStoredToken();
      if (!token) {
        setIsAuthenticated(false);
        setAdmin(null);
        setAuthReady(true);
        return;
      }

      const rawCached = getStoredRawAdmin();
      const cachedProfile = getStoredAdmin();
      const canHydrateCached = Boolean(cachedProfile && hasRbacProfileShape(rawCached));

      if (canHydrateCached && cachedProfile) {
        setAdmin(cachedProfile);
        setIsAuthenticated(true);
        setAuthReady(true);
        syncAuthorizedContextData(cachedProfile);
      }

      try {
        const profile = await api.getAdminProfile();
        updateStoredAdmin(profile);
        setAdmin(profile);
        setIsAuthenticated(true);
        syncAuthorizedContextData(profile);
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 401) {
          clearStoredAuth();
          setIsAuthenticated(false);
          setAdmin(null);
        } else if (!canHydrateCached) {
          setIsAuthenticated(false);
          setAdmin(null);
        }
      } finally {
        setAuthReady(true);
      }
    };

    initAuth();

    return () => {
      unsub();
    };
  }, [syncAuthorizedContextData, toast]);

  // Formatted settings object for backward compatibility
  const settings: EventSettings = {
    name: event?.eventName || "No Active Event",
    eventDate: event?.eventDate || "",
    timezone: event?.timezone || "Asia/Kolkata",
    barcode: "CODE_128",
    status: event?.status || "INACTIVE",
  };

  const Icon = { success: CheckCircle2, error: XCircle, info: Info };
  const tone = {
    success: "text-[#9ef587] border-emerald-400/25 bg-[#0c1a11]/95",
    error: "text-rose-400 border-rose-400/25 bg-[#1a0d10]/95",
    info: "text-sky-400 border-sky-400/25 bg-[#0c141c]/95",
  };

  useEffect(() => {
    if (isAuthenticated && hasPermission(admin, "attendees:view") && selectedEventId) {
      void refreshTotalAttendees(selectedEventId);
    }
  }, [admin, isAuthenticated, refreshTotalAttendees, selectedEventId]);

  return (
    <AppCtx.Provider
      value={{
        events,
        eventsLoading,
        event,
        selectedEventId,
        selectedEvent,
        setSelectedEventId,
        eventLoading,
        eventError,
        eventForbidden,
        refreshEvent,
        refreshEvents,
        createEvent: handleCreateEvent,
        updateEvent: handleUpdateEvent,
        setEventStatus: handleSetEventStatus,
        settings,

        counters,
        counterSummary,
        counterPagination,
        countersLoading,
        countersError,
        countersForbidden,
        fetchCounters,
        createCounter: handleCreateCounter,
        updateCounter: handleUpdateCounter,
        setCounterStatus: handleSetCounterStatus,
        resetCounterPassword: handleResetCounterPassword,

        totalAttendees,
        refreshTotalAttendees,

        toast,
        admin,
        isAuthenticated,
        authReady,
        login,
        refreshProfile,
        logout,
      }}
    >
      {children}
      <div
        className="fixed bottom-4 right-4 z-[80] flex w-88 max-w-[calc(100vw-2rem)] flex-col gap-2"
        role="status"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const I = Icon[t.kind];
          return (
            <div
              key={t.id}
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-sm shadow-2xl backdrop-blur-xl transition-all duration-200 ${tone[t.kind]}`}
            >
              <I className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="font-medium text-zinc-100">{t.msg}</span>
            </div>
          );
        })}
      </div>
    </AppCtx.Provider>
  );
}
