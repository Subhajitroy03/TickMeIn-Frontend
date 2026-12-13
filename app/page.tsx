"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  ChevronRight,
  CircleCheck,
  QrCode,
  ScanLine,
  ShieldCheck,
  UsersRound,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";

const features = [
  {
    icon: UsersRound,
    title: "One clear attendee view",
    description:
      "Keep registrations, attendee details, and event-specific fields together in one searchable workspace.",
  },
  {
    icon: ScanLine,
    title: "Fast, confident check-ins",
    description:
      "Give on-site teams a simple way to scan passes, validate entries, and keep queues moving.",
  },
  {
    icon: BarChart3,
    title: "Live event visibility",
    description:
      "Follow attendance, counter activity, and scan outcomes while your event is in progress.",
  },
  {
    icon: ShieldCheck,
    title: "The right access for every team",
    description:
      "Give administrators and moderators the tools they need with permission-based access.",
  },
];

export default function LandingPage() {
  const { isAuthenticated, authReady } = useApp();
  const primaryHref = isAuthenticated ? "/dashboard" : "/login";
  const primaryLabel = isAuthenticated ? "Open dashboard" : "Get started";

  return (
    <main className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-48 top-24 h-[32rem] w-[32rem] rounded-full bg-[#9ef587]/[0.09] blur-[120px]" />
        <div className="absolute -right-48 top-64 h-[34rem] w-[34rem] rounded-full bg-emerald-500/[0.08] blur-[130px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(158,245,135,0.025)_1px,transparent_1px),linear-gradient(90deg,rgba(158,245,135,0.025)_1px,transparent_1px)] bg-[size:72px_72px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />
      </div>

      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
        <Link href="/" className="flex items-center gap-3" aria-label="TickmeIn home">
          <Image
            src="/logo.webp"
            alt=""
            width={40}
            height={40}
            priority
            className="h-10 w-10 object-contain drop-shadow-[0_0_16px_rgba(158,245,135,0.3)]"
          />
          <span className="text-xl font-bold tracking-tight text-white">TickmeIn</span>
        </Link>
        <nav className="flex items-center gap-3" aria-label="Main navigation">
          <a
            href="#how-it-works"
            className="hidden px-3 py-2 text-sm font-medium text-zinc-400 transition-colors hover:text-white sm:inline-flex"
          >
            How it works
          </a>
          <Link
            href={isAuthenticated ? "/dashboard" : "/login"}
            className="btn !rounded-full !px-4 !py-2 text-sm"
          >
            {isAuthenticated ? "Dashboard" : "Sign in"}
            <ChevronRight className="h-4 w-4" />
          </Link>
        </nav>
      </header>

      <section className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-5 pb-24 pt-12 sm:px-8 sm:pt-20 lg:grid-cols-[1.02fr_0.98fr] lg:gap-16 lg:px-10 lg:pb-32 lg:pt-24">
        <div className="relative z-10">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#9ef587]/20 bg-[#9ef587]/[0.07] px-3.5 py-2 text-xs font-medium text-[#c0f7b2] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#9ef587] opacity-40" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#9ef587]" />
            </span>
            Event check-in, made effortless
          </div>

          <h1 className="max-w-3xl text-5xl font-semibold leading-[1.06] tracking-[-0.045em] text-white sm:text-6xl lg:text-[4.5rem]">
            Welcome every guest.
            <span className="mt-1 block bg-gradient-to-r from-[#b9fba5] via-[#8df17c] to-emerald-300 bg-clip-text text-transparent">
              Keep every moment moving.
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-base leading-7 text-zinc-400 sm:text-lg sm:leading-8">
            TickmeIn brings attendee management, quick QR check-ins, and live event
            insights into one calm, connected workspace—so your team can focus on
            the people at the door.
          </p>

          <div className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Link
              href={primaryHref}
              className="btn btn-primary group !rounded-full !px-6 !py-3 text-sm"
            >
              {primaryLabel}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#how-it-works"
              className="btn !rounded-full !border-white/[0.09] !bg-white/[0.035] !px-6 !py-3 text-sm !text-zinc-300 hover:!bg-white/[0.08]"
            >
              See how it works
              <ArrowDownRight className="h-4 w-4 text-zinc-500" />
            </a>
          </div>

          <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-medium text-zinc-500">
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[#9ef587]" /> Simple for on-site teams
            </span>
            <span className="inline-flex items-center gap-2">
              <Check className="h-3.5 w-3.5 text-[#9ef587]" /> Clear, live attendance
            </span>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[560px] lg:ml-auto">
          <div className="absolute -inset-8 rounded-[3rem] bg-[#9ef587]/[0.06] blur-3xl" />
          <div className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.11] bg-gradient-to-br from-[#15231a]/95 via-[#0c1510]/95 to-[#080e0a]/95 p-4 shadow-[0_32px_100px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(255,255,255,0.1)] backdrop-blur-xl sm:p-5">
            <div className="flex items-center justify-between border-b border-white/[0.07] px-1 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#9ef587]/10 text-[#9ef587] ring-1 ring-[#9ef587]/15">
                  <CalendarDays className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-white">Dashboard preview</p>
                  <p className="mt-0.5 text-[10px] text-zinc-500">An example event workspace</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/15 bg-emerald-400/[0.07] px-2.5 py-1 text-[10px] font-medium text-emerald-200">
                <span className="h-1.5 w-1.5 rounded-full bg-[#9ef587]" />
                Preview
              </span>
            </div>

            <div className="mt-4 rounded-2xl border border-white/[0.07] bg-black/20 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                    Sample event
                  </p>
                  <h2 className="mt-2 text-lg font-semibold tracking-tight text-white sm:text-xl">
                    The Next Chapter
                  </h2>
                  <p className="mt-1 text-xs text-zinc-500">Guest check-in is underway</p>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9ef587]/15 bg-[#9ef587]/[0.07] text-[#aef99b]">
                  <QrCode className="h-5 w-5" />
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-500">Guests checked in</span>
                    <CircleCheck className="h-3.5 w-3.5 text-[#9ef587]" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-white">1,284</p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.07]">
                    <div className="h-full w-[72%] rounded-full bg-gradient-to-r from-[#9ef587] to-emerald-400" />
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.06] bg-white/[0.025] p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-500">Active counters</span>
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tracking-tight text-white">08</p>
                  <p className="mt-2 text-[10px] text-emerald-200">All systems ready</p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-400/[0.09] text-emerald-200">
                    <ScanLine className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-zinc-200">Last successful scan</p>
                    <p className="mt-0.5 text-[10px] text-zinc-500">Guest pass verified · just now</p>
                  </div>
                </div>
                <span className="text-[10px] font-medium text-[#aef99b]">Accepted</span>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between px-1 pb-1 pt-1">
              <div className="flex -space-x-2">
                {["A", "M", "S", "T"].map((initial, index) => (
                  <span
                    key={initial}
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#0b130d] text-[9px] font-semibold ${
                      index % 2 === 0
                        ? "bg-[#9ef587]/20 text-[#c5f8b8]"
                        : "bg-emerald-900 text-emerald-200"
                    }`}
                  >
                    {initial}
                  </span>
                ))}
              </div>
              <p className="text-[10px] text-zinc-500">Your whole event team, in sync</p>
            </div>
          </div>
          <div className="absolute -bottom-5 -left-5 hidden items-center gap-2.5 rounded-2xl border border-white/[0.1] bg-[#101a13]/95 px-4 py-3 shadow-xl backdrop-blur-xl sm:flex">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-400/10 text-emerald-200">
              <CircleCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-[11px] font-semibold text-white">Pass verified</p>
              <p className="mt-0.5 text-[10px] text-zinc-500">Quick. Clear. Checked in.</p>
            </div>
          </div>
        </div>
      </section>

      <section
        id="how-it-works"
        className="relative border-y border-white/[0.06] bg-black/10 px-5 py-20 sm:px-8 lg:px-10 lg:py-24"
      >
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#aef99b]">
              Everything in one flow
            </p>
            <h2 className="mt-4 text-3xl font-semibold tracking-tight text-white sm:text-4xl">
              From registration to the room.
            </h2>
            <p className="mt-4 text-sm leading-6 text-zinc-400 sm:text-base">
              The essential tools behind a smoother welcome, designed to work together
              from the first guest list to the final attendance report.
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:mt-16 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, description }, index) => (
              <article
                key={title}
                className="group rounded-2xl border border-white/[0.07] bg-gradient-to-br from-white/[0.045] to-white/[0.015] p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#9ef587]/20 hover:bg-[#9ef587]/[0.035] sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#9ef587]/15 bg-[#9ef587]/[0.08] text-[#aef99b] transition-transform duration-300 group-hover:scale-105">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-mono text-[10px] text-zinc-600">
                    0{index + 1}
                  </span>
                </div>
                <h3 className="mt-6 text-sm font-semibold text-white">{title}</h3>
                <p className="mt-2 text-xs leading-5 text-zinc-400">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="relative mx-auto flex max-w-7xl flex-col items-center justify-between gap-7 px-5 py-16 sm:px-8 md:flex-row lg:px-10 lg:py-20">
        <div className="max-w-2xl text-center md:text-left">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#aef99b]">
            Make the first moment count
          </p>
          <h2 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            A better check-in starts with a calmer workflow.
          </h2>
          <p className="mt-3 text-sm leading-6 text-zinc-400">
            Keep your event team connected and every arrival moving in the right direction.
          </p>
        </div>
        <Link href={primaryHref} className="btn btn-primary group !rounded-full !px-6 !py-3">
          {primaryLabel}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      </section>

      <footer className="border-t border-white/[0.06] px-5 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 text-xs text-zinc-600 sm:flex-row">
          <div className="flex items-center gap-2">
            <Image src="/logo.webp" alt="" width={20} height={20} className="h-5 w-5 opacity-70" />
            <span>TickmeIn</span>
          </div>
          <p>Thoughtful event check-in, from hello to handled.</p>
          <Link
            href={authReady && isAuthenticated ? "/dashboard" : "/login"}
            className="transition-colors hover:text-zinc-300"
          >
            {authReady && isAuthenticated ? "Go to dashboard" : "Administrator sign in"}
          </Link>
        </div>
      </footer>
    </main>
  );
}
