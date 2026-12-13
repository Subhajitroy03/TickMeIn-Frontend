"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowLeft, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import * as api from "@/lib/api";
import { setStoredAuth } from "@/lib/auth";
import {
  getDefaultAllowedRoute,
  hasRbacProfileShape,
  normalizeAdminProfile,
} from "@/lib/permissions";
import type { AdminUser } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, authReady, admin, login, toast } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  useEffect(() => {
    if (authReady && isAuthenticated) {
      router.replace(getDefaultAllowedRoute(admin));
    }
  }, [admin, authReady, isAuthenticated, router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setErrorDetails([]);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    if (!password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    setSubmitting(true);

    try {
      const data = await api.adminLogin({
        email: trimmedEmail,
        password,
      });

      let user: AdminUser =
        normalizeAdminProfile(data.admin) || {
          email: trimmedEmail,
          permissions: [],
        };

      if (!hasRbacProfileShape(data.admin)) {
        setStoredAuth(data.token, data.expiresAt, user);
        const me = await api.getAdminProfile().catch(() => null);
        if (me) user = me;
      }

      login(data.token, data.expiresAt, user);
      const displayName = user.email || trimmedEmail;
      toast(`Welcome back, ${displayName}`, "success");
      router.replace(getDefaultAllowedRoute(user));
    } catch (err: unknown) {
      if (err instanceof api.ApiError) {
        if (err.status === 401) {
          setErrorMessage("Invalid email or password. Please verify your credentials.");
        } else if (err.status === 422) {
          setErrorMessage(err.message || "Validation failed. Please verify your input.");
          if (Array.isArray(err.details) && err.details.length > 0) {
            const list = err.details.map((d: unknown) => {
              if (typeof d === "string") return d;
              if (d && typeof d === "object" && "message" in d) {
                return String((d as { message?: unknown }).message);
              }
              return JSON.stringify(d);
            });
            setErrorDetails(list);
          }
        } else if (err.status === 429) {
          setErrorMessage(err.message || "Too many login attempts. Please wait before trying again.");
        } else {
          setErrorMessage(err.message || "An unexpected error occurred during authentication.");
        }
      } else {
        const msg = err instanceof Error ? err.message : "Failed to sign in";
        setErrorMessage(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      <Link
        href="/"
        className="absolute left-5 top-5 inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.035] px-3.5 py-2 text-sm font-medium text-zinc-300 transition-colors hover:border-[#9ef587]/25 hover:bg-[#9ef587]/[0.07] hover:text-white sm:left-8 sm:top-8"
      >
        <ArrowLeft className="h-4 w-4 text-[#9ef587]" />
        Back to home
      </Link>

      {/* Ambient Dark Green Glossy Glows */}
      <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#9ef587]/15 blur-3xl" />
        <div className="absolute -bottom-32 -right-24 h-[28rem] w-[28rem] rounded-full bg-emerald-500/15 blur-3xl" />
      </div>

      <div className="w-full max-w-md py-8">
        <div className="rounded-3xl border border-white/[0.1] bg-gradient-to-br from-[#132018]/92 via-[#0c150f]/95 to-[#080d0a]/98 p-7 shadow-[0_24px_65px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)] backdrop-blur-2xl sm:p-9">
          {/* Brand Header */}
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex items-center justify-center gap-2.5">
              <Image
                src="/logo.webp"
                alt="TickmeIn logo"
                width={40}
                height={40}
                priority
                className="h-10 w-10 shrink-0 object-contain drop-shadow-[0_0_16px_rgba(158,245,135,0.35)]"
              />
              <span className="text-2xl font-extrabold tracking-tight text-white">TickmeIn</span>
            </div>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Event Check-In Administration
            </p>
          </div>

          <div className="mb-6 border-t border-white/[0.08] pt-5 text-center">
            <h1 className="text-xl font-bold tracking-tight text-white">Sign In</h1>
          </div>

          {errorMessage && (
            <div
              className="mb-5 flex items-start gap-3 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3.5 text-sm text-rose-200 backdrop-blur-md"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <div className="flex-1 space-y-1">
                <p className="font-medium">{errorMessage}</p>
                {errorDetails.length > 0 && (
                  <ul className="list-inside list-disc text-xs text-rose-300">
                    {errorDetails.map((detail, idx) => (
                      <li key={idx}>{detail}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="label font-medium text-zinc-300" htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                className="input"
                type="text"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                autoComplete="email username"
                disabled={submitting}
                required
              />
            </div>

            <div>
              <label className="label font-medium text-zinc-300" htmlFor="password">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  className="input pr-10"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                  disabled={submitting}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-zinc-400 hover:text-zinc-200 focus:outline-none"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              className="btn btn-primary w-full justify-center py-2.5"
              type="submit"
              disabled={submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                <>
                  <LogIn className="h-4 w-4" />
                  Sign In
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </main>
  );
}
