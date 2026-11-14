"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { counters as initialCounters, defaultSettings } from "@/lib/data";
import type { Counter, EventSettings } from "@/lib/types";

type Kind = "success" | "error" | "info";
interface Ctx {
  settings: EventSettings;
  setSettings: (s: EventSettings) => void;
  counters: Counter[];
  setCounters: (counters: Counter[]) => void;
  toast: (msg: string, kind?: Kind) => void;
  isAuthenticated: boolean;
  authReady: boolean;
  login: () => void;
  logout: () => void;
}
const AppCtx = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(AppCtx); if (!c) throw new Error("AppProvider missing"); return c; };

export default function AppProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<EventSettings>(defaultSettings);
  const [counters, setCounters] = useState<Counter[]>(initialCounters);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: Kind }[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  useEffect(() => {
    setIsAuthenticated(sessionStorage.getItem("kratu-admin-auth") === "true");
    const storedCounters = sessionStorage.getItem("kratu-counters");
    if (storedCounters) {
      try {
        const parsed = JSON.parse(storedCounters) as Counter[];
        if (Array.isArray(parsed)) setCounters(parsed);
      } catch {
        sessionStorage.removeItem("kratu-counters");
      }
    }
    setAuthReady(true);
  }, []);
  useEffect(() => {
    if (authReady) sessionStorage.setItem("kratu-counters", JSON.stringify(counters));
  }, [authReady, counters]);
  const login = useCallback(() => {
    sessionStorage.setItem("kratu-admin-auth", "true");
    setIsAuthenticated(true);
  }, []);
  const logout = useCallback(() => {
    sessionStorage.removeItem("kratu-admin-auth");
    setIsAuthenticated(false);
  }, []);
  const toast = useCallback((msg: string, kind: Kind = "success") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);
  const Icon = { success: CheckCircle2, error: XCircle, info: Info };
  const tone = { success: "text-emerald-600", error: "text-red-600", info: "text-indigo-600" };
  return (
    <AppCtx.Provider value={{ settings, setSettings, counters, setCounters, toast, isAuthenticated, authReady, login, logout }}>
      {children}
      <div className="fixed bottom-4 right-4 z-60 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => { const I = Icon[t.kind]; return (
          <div key={t.id} className="flex items-start gap-2 rounded-md border border-slate-200 bg-white px-3 py-2.5 text-sm shadow-md">
            <I className={`mt-0.5 h-4 w-4 shrink-0 ${tone[t.kind]}`} /><span>{t.msg}</span>
          </div>); })}
      </div>
    </AppCtx.Provider>
  );
}
