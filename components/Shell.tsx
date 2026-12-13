"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ComponentType } from "react";
import {
  BarChart3,
  CalendarDays,
  Compass,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MonitorSmartphone,
  ScanBarcode,
  Settings,
  ShieldCheck,
  Upload,
  Users,
  X,
} from "lucide-react";
import { useApp } from "./AppProvider";
import GuidedTour, { hasRouteTour } from "./GuidedTour";
import { fmtDate } from "@/lib/format";
import {
  getAdminRoleDisplayName,
  getDefaultAllowedRoute,
  hasAnyPermission,
  hasPermission,
  NAV_SECTIONS,
} from "@/lib/permissions";

const NAV_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  "/": LayoutDashboard,
  "/attendees": Users,
  "/import": Upload,
  "/mail": Mail,
  "/counters": MonitorSmartphone,
  "/scans": ScanBarcode,
  "/reports": BarChart3,
  "/account-roles": ShieldCheck,
  "/settings": Settings,
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [tourSignal, setTourSignal] = useState(0);
  const { event, admin, logout } = useApp();
  const showTourButton = hasRouteTour(path);

  const navItems = NAV_SECTIONS.filter((item) =>
    hasAnyPermission(admin, item.requiredAny)
  ).map((item) => ({
    ...item,
    icon: NAV_ICONS[item.href] || LayoutDashboard,
  }));

  const current =
    navItems.find((n) =>
      n.href === "/" ? path === "/" : path.startsWith(n.href)
    ) ??
    navItems[0] ?? {
      href: "",
      label: "Access Denied",
      icon: ShieldCheck,
    };

  const defaultRoute = getDefaultAllowedRoute(admin);
  const adminIdentifier = admin?.email || "Account";
  const adminRole = getAdminRoleDisplayName(admin);
  const initials = adminIdentifier.slice(0, 2).toUpperCase();
  const canViewEvents = hasPermission(admin, "events:view");
  const eventDisplayName = canViewEvents
    ? event?.eventName || "No Active Event"
    : "TickmeIn";

  const sidebar = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#0e1a12] via-[#09110c] to-[#060a07]">
      <div className="border-b border-white/[0.07] px-5 py-4">
        <Link
          href={defaultRoute}
          className="flex items-center gap-2.5 transition-opacity hover:opacity-85"
        >
          <Image
            src="/logo.webp"
            alt="TickmeIn logo"
            width={32}
            height={32}
            priority
            className="h-8 w-8 shrink-0 object-contain drop-shadow-[0_0_12px_rgba(158,245,135,0.28)]"
          />
          <span className="text-lg font-bold tracking-tight text-white">TickmeIn</span>
        </Link>
      </div>
      <nav className="flex-1 space-y-1 p-3" aria-label="Main">
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = href === current.href;
          return (
            <Link
              key={href}
              href={href}
              prefetch
              onClick={() => setOpen(false)}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                active
                  ? "bg-gradient-to-r from-[#a6f88e] to-[#8ae972] text-[#07130a] font-semibold shadow-[0_4px_20px_rgba(158,245,135,0.24),inset_0_1px_0_rgba(255,255,255,0.45)]"
                  : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] border border-white/[0.05] px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#9ef587]/25 to-emerald-500/20 text-xs font-semibold text-[#a6f88e] ring-1 ring-[#9ef587]/30">
            {initials}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-medium text-zinc-100" title={adminIdentifier}>
              {adminIdentifier}
            </div>
            <div className="truncate text-xs text-zinc-400" title={adminRole}>
              {adminRole}
            </div>
          </div>
        </div>
        <button
          type="button"
          className="btn mt-2.5 w-full justify-center py-2 !border-rose-500/35 !bg-gradient-to-r !from-rose-500/25 !to-red-500/20 font-medium !text-rose-100 shadow-[0_4px_14px_rgba(244,63,94,0.14),inset_0_1px_0_rgba(255,255,255,0.12)] hover:!border-rose-400/55 hover:!from-rose-500/35 hover:!to-red-500/30 hover:!text-white hover:shadow-[0_6px_20px_rgba(244,63,94,0.28)]"
          onClick={logout}
        >
          <LogOut className="h-4 w-4 text-rose-300" />
          <span>Log out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-white/[0.07] lg:block">
        {sidebar}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setOpen(false)}
          />
          <aside className="relative h-full w-64 border-r border-white/10 shadow-2xl">
            <button
              className="absolute right-2 top-3 z-10 rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-white"
              onClick={() => setOpen(false)}
              aria-label="Close menu"
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.07] bg-[#09110c]/80 px-4 py-3.5 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.08] hover:text-white lg:hidden"
              onClick={() => setOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <div className="text-xs text-zinc-400">
                {eventDisplayName} / <span className="text-[#9ef587]">{current.label}</span>
              </div>
              <h1 className="text-lg font-semibold tracking-tight text-white">
                {current.label}
              </h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {showTourButton && (
              <button
                type="button"
                onClick={() => setTourSignal((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#9ef587]/25 bg-[#9ef587]/10 px-3 py-1 text-xs font-medium text-[#b5f9a3] transition-colors hover:border-[#9ef587]/45 hover:bg-[#9ef587]/20"
                title="Start interactive route guide"
              >
                <Compass className="h-3.5 w-3.5 text-[#9ef587]" />
                <span>Guide</span>
              </button>
            )}
            {canViewEvents &&
              (event?.eventDate ? (
                <div className="hidden items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-[#b5f9a3] sm:flex">
                  <CalendarDays className="h-3.5 w-3.5 text-[#9ef587]" />
                  {fmtDate(event.eventDate)}
                </div>
              ) : (
                <div className="hidden items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs font-medium text-zinc-400 sm:flex">
                  <CalendarDays className="h-3.5 w-3.5 text-zinc-500" />
                  No active event
                </div>
              ))}
            <div
              className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#a6f88e] to-[#4ade80] text-xs font-bold text-[#07130a] shadow-[0_0_16px_rgba(158,245,135,0.25)]"
              title={`${adminIdentifier} (${adminRole})`}
            >
              {initials}
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
      <GuidedTour pathname={path} admin={admin} manualOpenSignal={tourSignal} />
    </div>
  );
}
