"use client";

import { useState } from "react";
import { ArrowRight, CheckCircle2, Shield } from "lucide-react";

export function AdminLoginForm({
  apiBasePath,
  initialError = "",
}: {
  apiBasePath: string;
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
      const res = await fetch(`${apiBasePath}/auth/magic-link`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Unable to process request.");
        return;
      }
      setStatus("sent");
      setMessage(data.message);
    } catch {
      setStatus("error");
      setMessage("Network error.");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label
          htmlFor="admin-email"
          className="block text-xs font-medium text-neutral-300"
        >
          Allow-listed Admin Email
        </label>
        <input
          id="admin-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="ops@citruslabs.com"
          className="mt-2 h-11 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-4 text-sm text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={status === "loading"}
        className="inline-flex h-11 w-full items-center justify-between rounded-xl bg-[#FF5416] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
      >
        <span className="inline-flex items-center gap-2">
          <Shield className="h-4 w-4" />
          {status === "loading" ? "Sending..." : "Send Admin Login Link"}
        </span>
        <ArrowRight className="h-4 w-4" />
      </button>

      {status === "sent" && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {status === "error" && message && (
        <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
          {message}
        </p>
      )}
    </form>
  );
}
