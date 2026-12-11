"use client";

import { useState } from "react";
import { ArrowRight, Lock, Mail, User } from "lucide-react";
import { getStoredFirstTouchAttribution } from "@/lib/analytics/client";

export function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.08.72-2.46 1.16-4.23 1.16-3.26 0-6.02-2.2-7-5.16H1.01v3.14C3.05 21.18 7.21 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5 13.99c-.25-.72-.39-1.49-.39-2.29s.14-1.57.39-2.29V6.27H1.01C.37 7.55 0 9.01 0 11.7s.37 4.15 1.01 5.43L5 13.99Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.82 1.01 6.27L5 9.41c.98-2.96 3.74-5.16 7-5.16Z"
      />
    </svg>
  );
}

export function LoginForm({
  nextPath = "/vault",
  initialError = "",
  initialMode = "login",
}: {
  nextPath?: string;
  initialError?: string;
  initialMode?: "login" | "register";
}) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialError);

  function switchMode(nextMode: "login" | "register") {
    setMode(nextMode);
    setError("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (mode === "register" && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const endpoint =
        mode === "register" ? "/api/auth/register" : "/api/auth/login";

      const payload =
        mode === "register"
          ? {
              name: name.trim(),
              email,
              password,
              marketingOptIn,
              next: nextPath,
              ...getStoredFirstTouchAttribution(),
            }
          : {
              email,
              password,
              next: nextPath,
            };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        setLoading(false);
        return;
      }

      window.location.href = data.redirectTo ?? nextPath;
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Mode switcher */}
      <div className="grid grid-cols-2 rounded-full border border-white/10 bg-[#0B0B0B] p-1">
        <button
          type="button"
          onClick={() => switchMode("login")}
          className={`rounded-full py-2 text-xs font-semibold transition-colors ${
            mode === "login"
              ? "bg-[#FF5416] text-white"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => switchMode("register")}
          className={`rounded-full py-2 text-xs font-semibold transition-colors ${
            mode === "register"
              ? "bg-[#FF5416] text-white"
              : "text-neutral-400 hover:text-white"
          }`}
        >
          Create Account
        </button>
      </div>

      {/* Google OAuth Sign-In */}
      <a
        href={`/api/auth/google?next=${encodeURIComponent(nextPath)}${
          mode === "register" && marketingOptIn ? "&marketing=1" : ""
        }`}
        className="flex h-12 w-full items-center justify-center gap-3 rounded-full border border-white/15 bg-[#1B1B1B] px-5 text-sm font-medium text-white transition-colors hover:border-white/30 hover:bg-[#222222]"
      >
        <GoogleMark />
        <span>Continue with Google</span>
      </a>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-white/10" />
        <span className="text-[11px] uppercase tracking-wider text-neutral-500">
          or with email
        </span>
        <div className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "register" && (
          <div>
            <label
              htmlFor="auth-name"
              className="block text-xs font-medium text-neutral-300"
            >
              Name (optional)
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                id="auth-name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] pl-11 pr-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="block text-xs font-medium text-neutral-300"
          >
            Email address
          </label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@domain.com"
              className="h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] pl-11 pr-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="block text-xs font-medium text-neutral-300"
          >
            Password {mode === "register" ? "(min 8 characters)" : ""}
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === "register" ? 8 : 1}
              autoComplete={
                mode === "register" ? "new-password" : "current-password"
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] pl-11 pr-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
            />
          </div>
        </div>

        {mode === "register" && (
          <div>
            <label
              htmlFor="auth-confirm"
              className="block text-xs font-medium text-neutral-300"
            >
              Confirm password
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
              <input
                id="auth-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="••••••••••••"
                className="h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] pl-11 pr-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
              />
            </div>
          </div>
        )}

        {mode === "register" && (
          <label className="flex cursor-pointer items-start gap-2.5 px-1 text-xs text-neutral-300">
            <input
              type="checkbox"
              checked={marketingOptIn}
              onChange={(e) => setMarketingOptIn(e.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-white/25 bg-[#0B0B0B] accent-[#FF5416]"
            />
            <span>
              Send me occasional new wallpaper drops and offer updates (unsubscribe anytime).
            </span>
          </label>
        )}

        <button
          type="submit"
          disabled={loading}
          className="group inline-flex h-12 w-full items-center justify-between rounded-full bg-[#FF5416] pl-5 pr-2 text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
        >
          <span>
            {loading
              ? mode === "register"
                ? "Creating Account..."
                : "Signing In..."
              : mode === "register"
              ? "Create Account & Continue"
              : "Sign In"}
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#FF5416] transition-transform group-hover:translate-x-0.5">
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>

        {error && (
          <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
