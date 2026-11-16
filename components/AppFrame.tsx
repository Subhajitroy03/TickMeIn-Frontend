"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useApp } from "./AppProvider";
import Shell from "./Shell";

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, authReady, admin } = useApp();
  const isLoginPage = pathname === "/login";
  const [isNavigating, setIsNavigating] = useState(false);

  const role = (admin?.role || "").trim().toLowerCase();
  const isModerator = role === "moderator";

  // Allowed paths for moderators: only Overview, Attendees, Scan Records
  const isAllowedForModerator =
    pathname === "/" ||
    pathname === "/attendees" ||
    pathname.startsWith("/attendees/") ||
    pathname === "/scans" ||
    pathname.startsWith("/scans/");

  const isModeratorBlocked = isAuthenticated && isModerator && !isAllowedForModerator;

  useEffect(() => {
    setIsNavigating(false);
  }, [pathname]);

  useEffect(() => {
    const handleLinkClick = (event: Event) => {
      const mouseEvent = event as globalThis.MouseEvent;
      if (
        mouseEvent.defaultPrevented ||
        mouseEvent.button !== 0 ||
        mouseEvent.metaKey ||
        mouseEvent.ctrlKey ||
        mouseEvent.shiftKey ||
        mouseEvent.altKey
      )
        return;
      const target = event.target as HTMLElement;
      const link = target.closest("a");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      setIsNavigating(true);
    };
    document.addEventListener("click", handleLinkClick, true);
    return () => document.removeEventListener("click", handleLinkClick, true);
  }, []);

  // Strict route guards
  useEffect(() => {
    if (!authReady) return;

    if (!isLoginPage && !isAuthenticated) {
      router.replace("/login");
    } else if (isLoginPage && isAuthenticated) {
      router.replace("/");
    } else if (isModeratorBlocked) {
      router.replace("/");
    } else if (isAuthenticated && pathname === "/moderators") {
      router.replace("/account-roles");
    }
  }, [authReady, isAuthenticated, isLoginPage, isModeratorBlocked, pathname, router]);

  if (
    !authReady ||
    (!isLoginPage && !isAuthenticated) ||
    (isLoginPage && isAuthenticated) ||
    isModeratorBlocked
  ) {
    return <LoadingScreen />;
  }

  return (
    <>
      {isLoginPage ? children : <Shell>{children}</Shell>}
      {isNavigating && <LoadingScreen overlay />}
    </>
  );
}

function LoadingScreen({ overlay = false }: { overlay?: boolean }) {
  return (
    <main
      className={`${
        overlay ? "fixed inset-0 z-[70] bg-slate-50/75 backdrop-blur-[1px]" : "min-h-screen bg-slate-50"
      } flex items-center justify-center`}
      role="status"
      aria-live="polite"
      aria-label="Loading page"
    >
      <div className="flex flex-col items-center gap-3 text-sm text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-slate-200 border-t-indigo-600" aria-hidden="true" />
        <span className="font-medium">Loading....</span>
      </div>
    </main>
  );
}
