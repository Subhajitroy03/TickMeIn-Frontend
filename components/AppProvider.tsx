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
  getStoredToken,
  onUnauthorized,
  setStoredAuth,
} from "@/lib/auth";
import * as api from "@/lib/api";

type Kind = "success" | "error" | "info";

interface Ctx {
  // Event
  event: ApiEvent | null;
  eventLoading: boolean;
  eventError: string | null;
  eventNotFound: boolean;
  refreshEvent: () => Promise<ApiEvent | null>;
  createEvent: (payload: CreateEventInput) => Promise<ApiEvent>;
  updateEvent: (payload: UpdateEventInput) => Promise<ApiEvent>;
  setEventStatus: (status: EventStatus) => Promise<ApiEvent>;
  settings: EventSettings;

  // Real Counters
  counters: ApiCounter[];
  counterSummary: CounterSummary | null;
  counterPagination: CounterPagination | null;
  countersLoading: boolean;
  countersError: string | null;
  fetchCounters: (params?: ListCountersParams) => Promise<ListCountersResponse | null>;
  createCounter: (payload: CreateCounterInput) => Promise<ApiCounter>;
  updateCounter: (id: string, payload: UpdateCounterInput) => Promise<ApiCounter>;
  setCounterStatus: (id: string, isEnabled: boolean) => Promise<ApiCounter>;
  resetCounterPassword: (id: string, password: string) => Promise<void>;

  // Total Attendees Count
  totalAttendees: number;
  refreshTotalAttendees: () => Promise<number>;

  // Feedback & Toasts
  toast: (msg: string, kind?: Kind) => void;

  // Authentication
  admin: AdminUser | null;
  isAuthenticated: boolean;
  authReady: boolean;
  login: (token: string, expiresAt: string, admin: AdminUser) => void;
  logout: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export const useApp = () => {
  const c = useContext(AppCtx);
  if (!c) throw new Error("AppProvider missing");
  return c;
};

export default function AppProvider({ children }: { children: ReactNode }) {
  // Event state
  const [event, setEvent] = useState<ApiEvent | null>(null);
  const [eventLoading, setEventLoading] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);
  const [eventNotFound, setEventNotFound] = useState(false);

  // Counters state (real API)
  const [counters, setCounters] = useState<ApiCounter[]>([]);

  // Total Attendees Count
  const [totalAttendees, setTotalAttendees] = useState(0);

  const refreshTotalAttendees = useCallback(async (): Promise<number> => {
    try {
      const res = await api.listAttendees({ page: 1, pageSize: 1 });
      setTotalAttendees(res.pagination.total);
      return res.pagination.total;
    } catch {
      return 0;
    }
  }, []);
  const [counterSummary, setCounterSummary] = useState<CounterSummary | null>(null);
  const [counterPagination, setCounterPagination] = useState<CounterPagination | null>(null);
  const [countersLoading, setCountersLoading] = useState(false);
  const [countersError, setCountersError] = useState<string | null>(null);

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
  const refreshEvent = useCallback(async (): Promise<ApiEvent | null> => {
    setEventLoading(true);
    setEventError(null);
    try {
      const data = await api.getEvent();
      setEvent(data);
      setEventNotFound(false);
      return data;
    } catch (err: unknown) {
      if (err instanceof api.ApiError && err.status === 404) {
        setEvent(null);
        setEventNotFound(true);
        setEventError(null);
        return null;
      }
      const msg = err instanceof Error ? err.message : "Failed to load event";
      setEventError(msg);
      return null;
    } finally {
      setEventLoading(false);
    }
  }, []);

  const handleCreateEvent = useCallback(
    async (payload: CreateEventInput): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.createEvent(payload);
        setEvent(res.event);
        setEventNotFound(false);
        setEventError(null);
        toast(res.message || "Event created successfully", "success");
        return res.event;
      } catch (err: unknown) {
        if (err instanceof api.ApiError && (err.status === 409 || err.code === "EVENT_ALREADY_EXISTS")) {
          toast("An event already exists. Loaded existing event.", "info");
          const existing = await refreshEvent();
          if (existing) return existing;
        }
        const msg = err instanceof Error ? err.message : "Failed to create event";
        toast(msg, "error");
        throw err;
      } finally {
        setEventLoading(false);
      }
    },
    [refreshEvent, toast]
  );

  const handleUpdateEvent = useCallback(
    async (payload: UpdateEventInput): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.updateEvent(payload);
        setEvent(res.event);
        setEventError(null);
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
    async (status: EventStatus): Promise<ApiEvent> => {
      setEventLoading(true);
      try {
        const res = await api.setEventStatus(status);
        setEvent(res.event);
        setEventError(null);
        toast(res.message || `Event marked as ${status}`, "success");
        return res.event;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Failed to update event status";
        toast(msg, "error");
        throw err;
      } finally {
        setEventLoading(false);
      }
    },
    [toast]
  );

  // Counter Handlers
  const fetchCounters = useCallback(
    async (params: ListCountersParams = {}): Promise<ListCountersResponse | null> => {
      setCountersLoading(true);
      setCountersError(null);
      try {
        const data = await api.listCounters(params);
        setCounters(data.items);
        setCounterSummary(data.summary);
        setCounterPagination(data.pagination);
        return data;
      } catch (err: unknown) {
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

  // Auth Handlers
  const logout = useCallback(() => {
    clearStoredAuth();
    setIsAuthenticated(false);
    setAdmin(null);
    setEvent(null);
    setEventNotFound(false);
    setEventError(null);
    setCounters([]);
    setCounterSummary(null);
    setCounterPagination(null);
    setTotalAttendees(0);
  }, []);

  const login = useCallback(
    (token: string, expiresAt: string, adminUser: AdminUser) => {
      setStoredAuth(token, expiresAt, adminUser);
      setAdmin(adminUser);
      setIsAuthenticated(true);
      refreshEvent();
      fetchCounters();
      refreshTotalAttendees();
    },
    [fetchCounters, refreshEvent, refreshTotalAttendees]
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

      try {
        const profile = await api.getAdminProfile();
        setAdmin(profile);
        setIsAuthenticated(true);
        await Promise.all([refreshEvent(), fetchCounters(), refreshTotalAttendees()]);
      } catch (err: unknown) {
        if (err instanceof api.ApiError && err.status === 401) {
          clearStoredAuth();
          setIsAuthenticated(false);
          setAdmin(null);
        } else {
          const cachedProfile = getStoredAdmin();
          if (cachedProfile) {
            setAdmin(cachedProfile);
            setIsAuthenticated(true);
          } else {
            setIsAuthenticated(false);
          }
        }
      } finally {
        setAuthReady(true);
      }
    };

    initAuth();

    return () => {
      unsub();
    };
  }, [fetchCounters, refreshEvent, toast]);

  // Formatted settings object for backward compatibility
  const settings: EventSettings = {
    name: event?.eventName || "Event",
    start: event?.day1Date || "",
    end: event?.day2Date || "",
    timezone: event?.timezone || "Asia/Kolkata",
    barcode: "CODE_128",
    status: event?.status || "INACTIVE",
  };

  const Icon = { success: CheckCircle2, error: XCircle, info: Info };
  const tone = {
    success: "text-emerald-600 border-emerald-200 bg-emerald-50/90",
    error: "text-red-600 border-red-200 bg-red-50/90",
    info: "text-indigo-600 border-indigo-200 bg-indigo-50/90",
  };

  return (
    <AppCtx.Provider
      value={{
        event,
        eventLoading,
        eventError,
        eventNotFound,
        refreshEvent,
        createEvent: handleCreateEvent,
        updateEvent: handleUpdateEvent,
        setEventStatus: handleSetEventStatus,
        settings,

        counters,
        counterSummary,
        counterPagination,
        countersLoading,
        countersError,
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
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm shadow-lg backdrop-blur-sm transition-all duration-200 ${tone[t.kind]}`}
            >
              <I className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="font-medium text-slate-900">{t.msg}</span>
            </div>
          );
        })}
      </div>
    </AppCtx.Provider>
  );
}
