"use client";

import {
  FileSpreadsheet,
  LineChart,
  MonitorSmartphone,
  QrCode,
  ShieldCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, type CSSProperties } from "react";
import { useApp } from "@/components/AppProvider";

const workspaceIndex = [
  {
    index: "01",
    title: "Attendees",
    description: "Registration lists, fields, and imports.",
  },
  {
    index: "02",
    title: "Counters",
    description: "Devices, operators, and access.",
  },
  {
    index: "03",
    title: "Scanning",
    description: "Accepted or rejected, and recorded.",
  },
  {
    index: "04",
    title: "Reporting",
    description: "Live attendance and clean exports.",
  },
];

const workflow = [
  {
    index: "01",
    title: "Build the guest list",
    description:
      "Import attendees from Excel, shape registration types, and keep every detail in one searchable directory.",
  },
  {
    index: "02",
    title: "Prepare your counters",
    description:
      "Create devices and operators, assign access, and decide which counters are allowed to accept scans.",
  },
  {
    index: "03",
    title: "Run check-in at the door",
    description:
      "Scan passes with clear accepted or rejected feedback, so the team always knows what happens next.",
  },
  {
    index: "04",
    title: "Review and export",
    description:
      "Follow live activity, audit rejected attempts, and export a clean report when the event closes.",
  },
];

const features: {
  index: string;
  title: string;
  description: string;
  icon: LucideIcon;
}[] = [
  {
    index: "01",
    title: "Attendee management",
    description:
      "Search, filter, and update records with registration types, contact details, and event-specific fields.",
    icon: Users,
  },
  {
    index: "02",
    title: "Bulk Excel import",
    description:
      "Start from a template, preview validation results, and import a clean list without manual entry.",
    icon: FileSpreadsheet,
  },
  {
    index: "03",
    title: "QR scan validation",
    description:
      "Every counter gives a clear accepted or rejected answer, with each attempt written to the record.",
    icon: QrCode,
  },
  {
    index: "04",
    title: "Counter operations",
    description:
      "Provision devices and operators, enable or disable counters, and manage sessions from one place.",
    icon: MonitorSmartphone,
  },
  {
    index: "05",
    title: "Live reporting",
    description:
      "Track attendance, counter activity, accepted entries, and rejected attempts while the event runs.",
    icon: LineChart,
  },
  {
    index: "06",
    title: "Role-based access",
    description:
      "Administrators keep control while moderators reach only the sections their role requires.",
    icon: ShieldCheck,
  },
];

const principles = [
  {
    title: "Prepared, not improvised",
    description:
      "Rosters, devices, and permissions are in place before the first guest arrives.",
  },
  {
    title: "Calm at the counter",
    description:
      "Every scan returns a clear answer, and every attempt is written down.",
  },
  {
    title: "Clear after the fact",
    description:
      "Live numbers while the event runs, exportable reports when it ends.",
  },
];

const accessGroups = [
  {
    label: "For administrators",
    title: "Full command of the event",
    description:
      "Set up the workspace, shape attendee data, and keep a complete view of the door.",
    items: [
      "Events and event settings",
      "Attendee configuration",
      "Counters and devices",
      "Roles and permissions",
      "Scan records and reports",
    ],
  },
  {
    label: "For moderators",
    title: "Only what the door needs",
    description:
      "A scoped view for on-site teams, without exposing setup or account controls.",
    items: [
      "Assigned attendee sections",
      "Bulk imports",
      "Scan records",
      "Counter operations",
      "Reports within their permission",
    ],
  },
];

const revealDelay = (index: number): CSSProperties =>
  ({ "--lp-delay": `${index * 70}ms` }) as CSSProperties;

export default function LandingPage() {
  const { isAuthenticated, authReady } = useApp();
  const signedIn = authReady && isAuthenticated;
  const primaryHref = signedIn ? "/dashboard" : "/login";
  const primaryLabel = signedIn ? "Open dashboard" : "Sign in";

  useEffect(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLElement>(".lp-reveal")
    );

    if (!("IntersectionObserver" in window)) {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return (
    <main className="lp-page relative min-h-screen overflow-x-clip">
      <noscript>
        <style>{`.lp-rise,.lp-reveal{opacity:1 !important;transform:none !important;animation:none !important}`}</style>
      </noscript>

      <header className="lp-header sticky top-0 z-50">
        <div className="lp-shell flex h-[76px] items-center justify-between gap-6">
          <Link href="/" className="lp-wordmark" aria-label="TickmeIn home">
            <Image
              src="/logo.webp"
              alt="TickmeIn logo"
              width={32}
              height={32}
              priority
              className="lp-wordmark-logo"
            />
            TickmeIn
          </Link>

          <nav className="hidden items-center gap-9 md:flex" aria-label="Main navigation">
            <a href="#workflow" className="lp-nav-link">
              Workflow
            </a>
            <a href="#platform" className="lp-nav-link">
              Platform
            </a>
            <a href="#access" className="lp-nav-link">
              Access
            </a>
          </nav>

          <Link href={primaryHref} className="lp-btn lp-btn-primary lp-btn-sm">
            {primaryLabel}
          </Link>
        </div>
      </header>

      <section className="lp-hero relative">
        <div className="lp-hero-wash" aria-hidden="true" />

        <div className="lp-shell lp-hero-grid relative">
          <div className="lp-hero-copy">
            <p className="lp-eyebrow lp-rise">Event check-in operations</p>

            <h1
              className="lp-display lp-rise mt-7"
              style={{ animationDelay: "80ms" }}
            >
              The <em>quietest</em> part of event day.
            </h1>

            <p
              className="lp-hero-lead lp-rise"
              style={{ animationDelay: "160ms" }}
            >
              TickmeIn brings attendee lists, QR validation, counter teams, and
              live reporting into one considered workspace — so the door keeps
              moving and your team stays calm.
            </p>

            <div
              className="lp-hero-actions lp-rise"
              style={{ animationDelay: "240ms" }}
            >
              <Link href={primaryHref} className="lp-btn lp-btn-primary">
                {primaryLabel}
              </Link>
              <a href="#workflow" className="lp-btn lp-btn-ghost">
                See the workflow
              </a>
            </div>

            <dl
              className="lp-hero-meta lp-rise"
              style={{ animationDelay: "320ms" }}
            >
              <div>
                <dt>Roster</dt>
                <dd>One clean attendee list</dd>
              </div>
              <div>
                <dt>Entry</dt>
                <dd>Scans the door can trust</dd>
              </div>
              <div>
                <dt>Oversight</dt>
                <dd>Reporting that keeps up</dd>
              </div>
            </dl>
          </div>

          <aside
            className="lp-index lp-rise"
            style={{ animationDelay: "200ms" }}
            aria-label="Inside the TickmeIn workspace"
          >
            <div className="lp-index-head">
              <p className="lp-index-caption">Inside the workspace</p>
              <p className="lp-index-note">All event day</p>
            </div>

            <ol className="lp-index-list">
              {workspaceIndex.map((item) => (
                <li key={item.title} className="lp-index-row">
                  <span className="lp-index-num">{item.index}</span>
                  <div>
                    <p className="lp-index-title">{item.title}</p>
                    <p className="lp-index-desc">{item.description}</p>
                  </div>
                </li>
              ))}
            </ol>

            <p className="lp-index-foot">
              Administrators and on-site teams work from the same source of
              truth.
            </p>
          </aside>
        </div>
      </section>

      <section id="workflow" className="lp-section lp-section-bordered">
        <div className="lp-shell">
          <div className="lp-section-head lp-reveal">
            <div>
              <p className="lp-eyebrow">How it works</p>
              <h2 className="lp-display lp-h2 mt-5">
                From guest list to gate report.
              </h2>
            </div>
            <p className="lp-lead">
              TickmeIn is arranged around the way events actually run: prepare
              the roster, equip the counters, scan at the door, and close with
              reporting that matches what happened.
            </p>
          </div>

          <ol className="lp-steps">
            {workflow.map((step, position) => (
              <li
                key={step.index}
                className="lp-step lp-reveal"
                style={revealDelay(position)}
              >
                <span className="lp-step-num">{step.index}</span>
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="platform" className="lp-section">
        <div className="lp-shell">
          <div className="lp-section-head lp-reveal">
            <div>
              <p className="lp-eyebrow">Platform</p>
              <h2 className="lp-display lp-h2 mt-5">
                Everything the door depends on.
              </h2>
            </div>
            <p className="lp-lead">
              The tools administrators and on-site teams need are connected in
              one workspace, with a clear record behind every decision.
            </p>
          </div>

          <div className="lp-feature-grid">
            {features.map((feature, position) => {
              const Icon = feature.icon;

              return (
                <article
                  key={feature.index}
                  className="lp-feature lp-reveal"
                  style={revealDelay(position % 3)}
                >
                  <div className="lp-feature-top">
                    <span className="lp-feature-icon" aria-hidden="true">
                      <Icon className="h-5 w-5" strokeWidth={1.7} />
                    </span>
                    <span className="lp-feature-index">{feature.index}</span>
                  </div>
                  <h3>{feature.title}</h3>
                  <p>{feature.description}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="lp-band">
        <div className="lp-shell lp-band-grid">
          <h2 className="lp-display lp-reveal">
            Built for the ten minutes before the doors open.
          </h2>

          <div className="lp-band-points">
            {principles.map((principle, position) => (
              <div
                key={principle.title}
                className="lp-band-point lp-reveal"
                style={revealDelay(position)}
              >
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="access" className="lp-section">
        <div className="lp-shell">
          <div className="lp-section-head lp-reveal">
            <div>
              <p className="lp-eyebrow">Access control</p>
              <h2 className="lp-display lp-h2 mt-5">
                The right people see the right tools.
              </h2>
            </div>
            <p className="lp-lead">
              Access is deliberate. Administrators hold the full picture, while
              moderators are scoped to the operational sections they need —
              nothing more, nothing hidden.
            </p>
          </div>

          <div className="lp-access-grid">
            {accessGroups.map((group, position) => (
              <article
                key={group.label}
                className="lp-role lp-reveal"
                style={revealDelay(position)}
              >
                <p className="lp-role-label">{group.label}</p>
                <h3>{group.title}</h3>
                <p className="lp-role-description">{group.description}</p>

                <ul className="lp-role-list">
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="lp-cta-wrap lp-section">
        <div className="lp-shell">
          <div className="lp-cta lp-reveal">
            <p className="lp-eyebrow lp-eyebrow-plain">Ready when the doors open</p>
            <h2 className="lp-display mt-5">Bring order to the door.</h2>
            <p className="lp-cta-lead">
              Sign in to manage attendees, counters, and live check-ins from one
              focused workspace.
            </p>

            <div className="lp-cta-actions">
              <Link href={primaryHref} className="lp-btn lp-btn-primary">
                {primaryLabel}
              </Link>
              <a href="#workflow" className="lp-btn lp-btn-quiet">
                Review the workflow
              </a>
            </div>

            <p className="lp-cta-note">
              Administrators and moderators use the same secure sign-in.
            </p>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <div className="lp-shell">
          <div className="lp-footer-grid">
            <div className="lp-footer-brand">
              <Link href="/" className="lp-wordmark" aria-label="TickmeIn home">
                <Image
                  src="/logo.webp"
                  alt="TickmeIn logo"
                  width={28}
                  height={28}
                  className="lp-wordmark-logo"
                />
                TickmeIn
              </Link>
              <p>
                Event check-in operations for attendee management, QR
                validation, counter teams, and live reporting.
              </p>
            </div>

            <nav className="lp-footer-col" aria-label="Product">
              <p>Product</p>
              <a href="#workflow">How it works</a>
              <a href="#platform">Platform</a>
              <a href="#access">Access control</a>
            </nav>

            <nav className="lp-footer-col" aria-label="Account">
              <p>Account</p>
              <Link href={primaryHref}>{signedIn ? "Dashboard" : "Sign in"}</Link>
            </nav>
          </div>

          <div className="lp-footer-bottom">
            <p>© {new Date().getFullYear()} TickmeIn. All rights reserved.</p>
            <p>Built for calmer event operations.</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
