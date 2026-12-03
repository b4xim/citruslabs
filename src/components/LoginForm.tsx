"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Mail } from "lucide-react";

export function LoginForm({
  nextPath = "/vault",
  initialError = "",
}: {
  nextPath?: string;
  initialError?: string;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "sent" | "error">(
    initialError ? "error" : "idle"
  );
  const [message, setMessage] = useState(initialError);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const res = await fetch("/api/auth/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, next: nextPath }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Unable to send sign-in link.");
        return;
      }
      setStatus("sent");
      setMessage(data.message);
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="login-email"
          className="block text-xs font-medium text-neutral-300"
        >
          Email address
        </label>
        <div className="relative mt-2">
          <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            id="login-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            className="h-12 w-full rounded-full border border-white/15 bg-[#0B0B0B] pl-11 pr-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="group inline-flex h-12 w-full items-center justify-between rounded-full bg-[#FF5416] pl-5 pr-2 text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
      >
        <span>{status === "loading" ? "Sending Magic Link..." : "Send Sign-In Link"}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#FF5416] transition-transform group-hover:translate-x-0.5">
          <ArrowRight className="h-4 w-4" />
        </span>
      </button>

      {status === "sent" && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {status === "error" && message && (
        <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-xs text-red-300">
          {message}
        </p>
      )}
    </form>
  );
}
