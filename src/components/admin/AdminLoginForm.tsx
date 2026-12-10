"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock, Shield, User } from "lucide-react";

export function AdminLoginForm({
  apiBasePath,
  initialError = "",
}: {
  apiBasePath: string;
  initialError?: string;
}) {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "error">(
    initialError ? "error" : "idle"
  );
  const [message, setMessage] = useState(initialError);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch(`${apiBasePath}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Invalid user ID or password.");
        return;
      }
      router.push(data.redirectTo ?? "/");
      router.refresh();
    } catch {
      setStatus("error");
      setMessage("Network error.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="admin-user-id"
          className="block text-xs font-medium text-neutral-300"
        >
          User ID
        </label>
        <div className="relative mt-2">
          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            id="admin-user-id"
            type="text"
            autoComplete="username"
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="admin"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#0B0B0B] pl-10 pr-4 text-sm text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor="admin-password"
          className="block text-xs font-medium text-neutral-300"
        >
          Password
        </label>
        <div className="relative mt-2">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            id="admin-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••••••"
            className="h-11 w-full rounded-xl border border-white/15 bg-[#0B0B0B] pl-10 pr-4 text-sm text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="inline-flex h-11 w-full items-center justify-between rounded-xl bg-[#FF5416] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
      >
        <span className="inline-flex items-center gap-2">
          <Shield className="h-4 w-4" />
          {status === "loading" ? "Signing in..." : "Sign In"}
        </span>
        <ArrowRight className="h-4 w-4" />
      </button>

      {status === "error" && message && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
          {message}
        </p>
      )}
    </form>
  );
}
