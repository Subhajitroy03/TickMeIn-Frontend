"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { BarChart3, CalendarDays, LayoutDashboard, LogOut, Menu, MonitorSmartphone, ScanBarcode, Settings, ShieldCheck, Upload, Users, X } from "lucide-react";
import { useApp } from "./AppProvider";
import { fmtDate } from "@/lib/format";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/attendees", label: "Attendees", icon: Users },
  { href: "/import", label: "Import Attendees", icon: Upload },
  { href: "/counters", label: "Counters & Devices", icon: MonitorSmartphone },
  { href: "/scans", label: "Scan Records", icon: ScanBarcode },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/account-roles", label: "Account Roles", icon: ShieldCheck },
  { href: "/settings", label: "Event Settings", icon: Settings },
];

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { event, settings, admin, logout } = useApp();

  const isModerator = admin?.role?.toLowerCase() === "moderator";
  const allowedModeratorHrefs = ["/", "/attendees", "/scans"];
  const navItems = isModerator
    ? nav.filter((n) => allowedModeratorHrefs.includes(n.href))
    : nav;

  const current = navItems.find((n) => (n.href === "/" ? path === "/" : path.startsWith(n.href))) ?? navItems[0];

  const adminIdentifier = admin?.email || admin?.loginId || "admin@example.com";
  const adminEmail = adminIdentifier;
  const adminRole = admin?.role === "moderator"
    ? "Moderator"
    : admin?.role === "admin"
      ? "Event Administrator"
      : (admin?.role || "Administrator");
  const initials = adminIdentifier.slice(0, 2).toUpperCase();
  const eventDisplayName = event?.eventName || settings.name || "Event";

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-slate-200 px-5 py-4">
        <a
          href="https://www.kratu.studio"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-2 transition-opacity hover:opacity-80"
          title="Visit Kratu Studio"
        >
          <Image
            src="/logo.png"
            alt="goopass"
            width={32}
            height={32}
            className="h-8 w-8 object-contain shrink-0"
          />
          <Image
            src="/text.png"
            alt="goopass"
            width={100}
            height={32}
            className="h-7 w-auto object-contain"
            priority
          />
        </a>
      </div>
      <nav className="flex-1 space-y-0.5 p-3" aria-label="Main">
        {navItems.map(({ href, label, icon: Icon }) => {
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
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white">{initials}</div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-slate-900" title={adminIdentifier}>{adminIdentifier}</div>
            <div className="text-xs text-slate-500">{adminRole}</div>
          </div>
        </div>
        <button className="btn mt-1 w-full justify-start text-red-600 hover:bg-red-50" onClick={logout}><LogOut className="h-4 w-4" />Log out</button>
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
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button className="rounded p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <div>
              <div className="text-xs text-slate-500">{eventDisplayName} / {current.label}</div>
              <h1 className="text-lg font-semibold text-slate-900">{current.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {event?.day1Date && event?.day2Date ? (
              <div className="hidden items-center gap-2 text-sm text-slate-600 sm:flex">
                <CalendarDays className="h-4 w-4 text-slate-400" />
                {fmtDate(event.day1Date)} – {fmtDate(event.day2Date)}
              </div>
            ) : null}
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-semibold text-white" title={`${adminIdentifier} (${adminRole})`}>
              {initials}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
        <footer className="border-t border-slate-200 bg-white py-4 px-4 text-center text-xs text-slate-500 sm:px-6">
          <p>© 2026 Kratu Des-Tech LLP. All rights reserved. Unauthorized reproduction, distribution, or modification of any part of this application is prohibited without prior written permission.</p>
        </footer>
      </div>
    </div>
  );
}
