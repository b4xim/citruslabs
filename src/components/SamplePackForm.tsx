"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { getStoredFirstTouchAttribution } from "@/lib/analytics/client";

export function SamplePackForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    setMessage("");

    try {
      const { anonSessionId, attribution } = getStoredFirstTouchAttribution();
      const res = await fetch("/api/sample-pack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, anonSessionId, attribution }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(data.error ?? "Something went wrong.");
        return;
      }
      setStatus("success");
      setMessage(data.message);
      setEmail("");
    } catch {
      setStatus("error");
      setMessage("Network error. Please try again.");
    }
  }

  return (
    <div className="mt-6">
      <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@domain.com"
          aria-label="Email address for free sample pack"
          className="h-12 flex-1 rounded-full border border-white/15 bg-[#0B0B0B] px-5 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
        />
        <button
          type="submit"
          disabled={status === "loading"}
          className="group inline-flex h-12 items-center justify-between gap-3 rounded-full bg-[#FF5416] pl-5 pr-2 text-sm font-medium text-white transition-colors hover:bg-[#FF672F] disabled:opacity-60"
        >
          <span>{status === "loading" ? "Sending..." : "Unlock 6 Free"}</span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#FF5416] transition-transform group-hover:translate-x-0.5">
            <ArrowRight className="h-4 w-4" />
          </span>
        </button>
      </form>

      {status === "success" && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-emerald-400">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
          <Link
            href="/gallery?tier=FREE"
            className="font-medium text-white underline decoration-[#FF5416] underline-offset-4 hover:text-[#FF7038]"
          >
            View Free Sample Set →
          </Link>
        </div>
      )}

      {status === "error" && (
        <p className="mt-3 text-sm text-red-400">{message}</p>
      )}
    </div>
  );
}
