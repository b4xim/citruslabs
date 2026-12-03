"use client";

import { useState } from "react";
import { CheckCircle2, Download, Mail } from "lucide-react";
import { trackClientEvent } from "@/lib/analytics/client";
import { DEVICE_LABELS } from "@/lib/constants";
import type { DeviceType } from "@prisma/client";

interface VariantItem {
  id: string;
  deviceType: DeviceType;
  width: number;
  height: number;
  format: string;
  sizeBytes: number;
}

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function VaultVariantActions({ variants }: { variants: VariantItem[] }) {
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  async function handleDownload(fileId: string) {
    setBusyKey(`dl:${fileId}`);
    setFeedback(null);

    try {
      const res = await fetch("/api/downloads/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "Download failed." });
        return;
      }

      // Trigger file download from expiring signed URL
      const a = document.createElement("a");
      a.href = data.downloadUrl;
      a.download = data.filename ?? "citruslabs-wallpaper";
      document.body.appendChild(a);
      a.click();
      a.remove();

      setFeedback({
        type: "ok",
        text: `Signed link generated (expires in ${Math.round(
          (data.expiresInSeconds ?? 300) / 60
        )} min).`,
      });
      trackClientEvent({
        eventType: "download",
        path: window.location.pathname,
        metadata: { deliveryMethod: "DIRECT" },
      });
    } catch {
      setFeedback({ type: "error", text: "Network error requesting download." });
    } finally {
      setBusyKey(null);
    }
  }

  async function handleEmail(fileId: string) {
    setBusyKey(`em:${fileId}`);
    setFeedback(null);

    try {
      const res = await fetch("/api/downloads/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error ?? "Email delivery failed." });
        return;
      }

      setFeedback({ type: "ok", text: data.message });
      trackClientEvent({
        eventType: "download",
        path: window.location.pathname,
        metadata: { deliveryMethod: "EMAIL" },
      });
    } catch {
      setFeedback({ type: "error", text: "Network error sending email." });
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-3">
      <ul className="divide-y divide-white/[0.06] text-xs">
        {variants.map((v) => (
          <li
            key={v.id}
            className="flex flex-wrap items-center justify-between gap-3 py-3"
          >
            <div>
              <p className="font-medium text-white">
                {DEVICE_LABELS[v.deviceType]}
              </p>
              <p className="mt-0.5 text-neutral-400">
                {v.width}×{v.height} · {v.format.toUpperCase()} ·{" "}
                {formatBytes(v.sizeBytes)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleDownload(v.id)}
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5416] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#FF672F] disabled:opacity-50"
              >
                <Download className="h-3.5 w-3.5" />
                <span>
                  {busyKey === `dl:${v.id}` ? "Preparing..." : "Download"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleEmail(v.id)}
                disabled={busyKey !== null}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1D1D1D] px-3.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-[#FF5416] hover:text-white disabled:opacity-50"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>
                  {busyKey === `em:${v.id}` ? "Sending..." : "Email me"}
                </span>
              </button>
            </div>
          </li>
        ))}
      </ul>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-2xl border p-3.5 text-xs ${
            feedback.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {feedback.type === "ok" && (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
}
