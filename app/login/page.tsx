"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AlertCircle, Eye, EyeOff, Loader2, LogIn } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import * as api from "@/lib/api";
import type { AdminUser } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, authReady, login, toast } = useApp();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<string[]>([]);

  useEffect(() => {
    if (authReady && isAuthenticated) {
      router.replace("/");
    }
  }, [authReady, isAuthenticated, router]);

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

      const user: AdminUser = data.admin || (data.moderator ? {
        id: data.moderator.id,
        email: (data.moderator as { email?: string; loginId?: string }).email || data.moderator.loginId,
        loginId: data.moderator.loginId,
        role: data.moderator.role || "moderator",
      } : { email: trimmedEmail, role: "admin" });

      login(data.token, data.expiresAt, user);
      const displayName = user.email || user.loginId || "Administrator";
      toast(`Welcome back, ${displayName}`, "success");
      router.replace("/");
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
    <main className="relative flex min-h-screen items-center justify-center p-4">
      {/* Background Graphic */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <Image
          src="/bg.png"
          alt="Portal background"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center"
        />
        {/* Subtle dark tint to provide contrast for the card & footer */}
        <div className="absolute inset-0 bg-slate-950/25 backdrop-blur-[1px]" />
      </div>

      <div className="w-full max-w-md py-8">
        <div className="rounded-2xl border border-white/50 bg-white/95 p-7 shadow-2xl backdrop-blur-md sm:p-9">
          {/* Brand Header */}
          <div className="mb-6 flex flex-col items-center text-center">
            <a
              href="https://www.kratu.studio"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2.5 transition-opacity hover:opacity-80"
              title="Visit Kratu Studio"
            >
              <Image
                src="/logo.png"
                alt="goopass"
                width={44}
                height={44}
                className="h-11 w-11 object-contain shrink-0"
              />
              <Image
                src="/text.png"
                alt="goopass"
                width={140}
                height={44}
                className="h-9 w-auto object-contain"
                priority
              />
            </a>
            <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Event Check-In Administration
            </p>
          </div>

          <div className="mb-6 border-t border-slate-100 pt-5">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">Sign In</h1>
            <p className="mt-1 text-sm text-slate-500">Enter your credentials to access the admin portal.</p>
          </div>

          {errorMessage && (
            <div
              className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50/90 p-3.5 text-sm text-red-800"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <div className="flex-1 space-y-1">
                <p className="font-medium">{errorMessage}</p>
                {errorDetails.length > 0 && (
                  <ul className="list-inside list-disc text-xs text-red-700">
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
              <label className="label font-medium text-slate-700" htmlFor="email">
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
              <label className="label font-medium text-slate-700" htmlFor="password">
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
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 focus:outline-none"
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
              className="btn btn-primary w-full justify-center py-2.5 shadow-md hover:shadow-lg transition-all"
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

        <footer className="mt-6 text-center text-xs text-slate-200/90 drop-shadow">
          <p>© 2026 Kratu Des-Tech LLP. All rights reserved. Unauthorized reproduction, distribution, or modification of any part of this application is prohibited without prior written permission.</p>
        </footer>
      </div>
    </main>
  );
}
