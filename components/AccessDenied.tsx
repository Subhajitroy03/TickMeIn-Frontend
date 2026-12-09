"use client";

import Link from "next/link";
import { ArrowLeft, LogOut, ShieldAlert } from "lucide-react";
import { useApp } from "./AppProvider";
import {
  getAdminRoleDisplayName,
  getAllowedNavSections,
  getDefaultAllowedRoute,
} from "@/lib/permissions";

export default function AccessDenied({
  title = "Access Denied",
  message,
  sectionName,
  showFallbackAction = true,
}: {
  title?: string;
  message?: string;
  sectionName?: string;
  showFallbackAction?: boolean;
}) {
  const { admin, logout } = useApp();
  const roleName = getAdminRoleDisplayName(admin);
  const allowedSections = getAllowedNavSections(admin);
  const defaultHref = getDefaultAllowedRoute(admin);
  const fallbackSection = allowedSections[0];

  const resolvedMessage =
    message ||
    (sectionName
      ? `Your role (${roleName}) does not have permission to access ${sectionName}.`
      : `Your role (${roleName}) does not have permission to view this resource.`);

  return (
    <div className="card mx-auto my-8 max-w-xl border-rose-500/20 p-8 text-center">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/15 text-rose-300 shadow-[0_0_24px_rgba(244,63,94,0.18)]">
        <ShieldAlert className="h-7 w-7" />
      </div>

      <h2 className="mt-5 text-xl font-bold tracking-tight text-white">{title}</h2>
      <p className="mt-2 text-sm text-zinc-300">{resolvedMessage}</p>

      <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-xs text-zinc-400">
        <span>Signed in role:</span>
        <span className="font-semibold text-zinc-200">{roleName}</span>
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        {showFallbackAction && fallbackSection ? (
          <Link href={defaultHref} className="btn btn-primary">
            <ArrowLeft className="h-4 w-4" />
            Go to {fallbackSection.label}
          </Link>
        ) : null}

        {allowedSections.length === 0 && (
          <button
            type="button"
            onClick={logout}
            className="btn border-rose-500/30 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25"
          >
            <LogOut className="h-4 w-4" />
            Log out
          </button>
        )}
      </div>
    </div>
  );
}
