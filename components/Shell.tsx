"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, CalendarDays, LayoutDashboard, LogOut, Menu, MonitorSmartphone, ScanBarcode, Settings, Upload, Users, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { fmtDate } from "@/lib/format";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/attendees", label: "Attendees", icon: Users },
  { href: "/import", label: "Import Attendees", icon: Upload },
  { href: "/counters", label: "Counters & Devices", icon: MonitorSmartphone },
  { href: "/scans", label: "Scan Records", icon: ScanBarcode },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/settings", label: "Event Settings", icon: Settings },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { settings, logout } = useApp();
  const current = nav.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href))) ?? nav[0];

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-5 py-4">
        <div className="text-lg font-bold tracking-tight text-slate-900">KRATU</div>
        <div className="mt-0.5 text-xs text-slate-500">{settings.name}</div>
      </div>
      <nav className="flex-1 space-y-0.5 p-3" aria-label="Main">
        {nav.map(({ href, label, icon: Icon }) => {
          const active = href === current.href;
          return (
            <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium ${active ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-100"}`}>
              <Icon className="h-4 w-4" />{label}
            </Link>);
        })}
      </nav>
      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">AM</div>
          <div className="min-w-0"><div className="truncate text-sm font-medium text-slate-900">Ananya Mehta</div><div className="text-xs text-slate-500">Event Administrator</div></div>
        </div>
        <button className="btn mt-1 w-full justify-start" onClick={logout}><LogOut className="h-4 w-4" />Log out</button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-slate-200 bg-white lg:block">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
          <aside className="relative h-full w-64 bg-white shadow-xl">
            <button className="absolute right-2 top-3 rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => setOpen(false)} aria-label="Close menu"><X className="h-4 w-4" /></button>
            {sidebar}
          </aside>
        </div>)}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <div>
              <div className="text-xs text-slate-500">{settings.name} / {current.label}</div>
              <h1 className="text-lg font-semibold text-slate-900">{current.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden items-center gap-2 text-sm text-slate-600 sm:flex"><CalendarDays className="h-4 w-4 text-slate-400" />{fmtDate(settings.start)} – {fmtDate(settings.end)}</div>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white" title="Ananya Mehta, Event Administrator">AM</div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
