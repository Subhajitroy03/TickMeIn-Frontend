"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { LockKeyhole, LogIn } from "lucide-react";
import { useApp } from "@/components/AppProvider";

export default function LoginPage() {
  const router = useRouter();
  const { isAuthenticated, login } = useApp();
  const [email, setEmail] = useState("admin@kratu.test");
  const [password, setPassword] = useState("admin");
  const [error, setError] = useState("");

  useEffect(() => {
    if (isAuthenticated) router.replace("/");
  }, [isAuthenticated, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError("Enter both email and password.");
      return;
    }
    setError("");
    login();
    router.replace("/");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="text-2xl font-bold tracking-tight text-slate-900">KRATU</div>
          <p className="mt-1 text-sm text-slate-500">Event check-in administration</p>
        </div>
        <div className="card p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-semibold text-slate-900">Admin sign in</h1>
            <p className="mt-1 text-sm text-slate-500">Sign in to manage your event.</p>
          </div>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label className="label" htmlFor="email">Email</label>
              <input id="email" className="input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
            </div>
            <div>
              <label className="label" htmlFor="password">Password</label>
              <input id="password" className="input" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
            </div>
            {error && <p className="text-sm text-red-600" role="alert">{error}</p>}
            <button className="btn btn-primary w-full" type="submit"><LogIn className="h-4 w-4" />Sign in</button>
          </form>
          <div className="mt-5 flex items-start gap-2 rounded-md bg-indigo-50 px-3 py-2.5 text-xs text-indigo-900">
            <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" />
            <span>Demo login: any non-empty email and password will work.</span>
          </div>
        </div>
      </div>
    </main>
  );
}
