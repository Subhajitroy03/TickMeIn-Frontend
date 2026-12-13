"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import {
  canAccessRoute,
  getAllowedNavSections,
  getDefaultAllowedRoute,
  getNavSectionForPath,
} from "@/lib/permissions";
import AccessDenied from "./AccessDenied";
import { useApp } from "./AppProvider";
import Shell from "./Shell";
import { BrandLoader } from "./ui";

export default function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const normalizedPathname = pathname?.replace(/\/+$/, "") || "/";
  const router = useRouter();
  const { isAuthenticated, authReady, admin } = useApp();
  const isPublicLanding = normalizedPathname === "/";
  const isLoginPage = normalizedPathname === "/login";
  const [isNavigating, setIsNavigating] = useState(false);

  const isLegacyRoleAlias =
    normalizedPathname === "/moderators" || normalizedPathname === "/roles";
  const allowedSections = getAllowedNavSections(admin);
  const defaultRoute = getDefaultAllowedRoute(admin);
  const currentSection = getNavSectionForPath(normalizedPathname);
  const isRoutePermitted =
    !isAuthenticated ||
    isPublicLanding ||
    isLoginPage ||
    canAccessRoute(admin, normalizedPathname);
  useEffect(() => {
    setIsNavigating(false);
  }, [pathname]);

  useEffect(() => {
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;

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
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(() => setIsNavigating(false), 6000);
    };
    document.addEventListener("click", handleLinkClick, true);
    return () => {
      document.removeEventListener("click", handleLinkClick, true);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  // Strict route guards
  useEffect(() => {
    if (!authReady) return;

    if (!isPublicLanding && !isLoginPage && !isAuthenticated) {
      router.replace("/login");
    } else if (isLoginPage && isAuthenticated) {
      router.replace(defaultRoute);
    } else if (isAuthenticated && isLegacyRoleAlias) {
      router.replace("/account-roles");
    }
  }, [
    authReady,
    defaultRoute,
    isAuthenticated,
    isLegacyRoleAlias,
    isLoginPage,
    isPublicLanding,
    router,
  ]);

  if (isPublicLanding) {
    return children;
  }

  if (
    !authReady ||
    (!isLoginPage && !isAuthenticated) ||
    (isLoginPage && isAuthenticated) ||
    (isAuthenticated && isLegacyRoleAlias)
  ) {
    return <LoadingScreen label={!authReady ? "Checking session..." : "Loading..."} />;
  }

  if (isLoginPage) {
    return (
      <>
        {isNavigating && <TopProgressBar />}
        {children}
      </>
    );
  }

  if (!isRoutePermitted) {
    return (
      <>
        {isNavigating && <TopProgressBar />}
        <Shell>
          {allowedSections.length === 0 ? (
            <AccessDenied
              title="No Sections Accessible"
              message="Your account currently has no section permissions assigned. Contact your administrator."
              showFallbackAction={false}
            />
          ) : (
            <AccessDenied sectionName={currentSection?.label} />
          )}
        </Shell>
      </>
    );
  }

  return (
    <>
      {isNavigating && <TopProgressBar />}
      <Shell>{children}</Shell>
    </>
  );
}

function TopProgressBar() {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[90] h-[3px] overflow-hidden bg-white/[0.04]"
      role="status"
      aria-live="polite"
      aria-label="Navigating"
    >
      <div className="h-full w-1/3 rounded-full bg-gradient-to-r from-[#84e66c] via-[#b7fb9f] to-[#4ade80] shadow-[0_0_16px_rgba(158,245,135,0.75)] animate-tmi-progress" />
    </div>
  );
}

function LoadingScreen({ label = "Loading..." }: { label?: string }) {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-[#060b08] p-4"
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <BrandLoader label={label} />
    </main>
  );
}
