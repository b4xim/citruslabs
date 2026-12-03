"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RefreshCw } from "lucide-react";

export function WebhookReplayButton({
  webhookEventId,
  apiBasePath,
}: {
  webhookEventId: string;
  apiBasePath: string;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resultMsg, setResultMsg] = useState("");

  async function handleReplay() {
    setLoading(true);
    setResultMsg("");
    try {
      const res = await fetch(
        `${apiBasePath}/webhooks/${encodeURIComponent(webhookEventId)}/replay`,
        {
          method: "POST",
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setResultMsg(data.error ?? "Replay failed");
      } else {
        setResultMsg(
          data.status === "processed"
            ? "Processed"
            : data.error ?? data.status
        );
        setConfirmOpen(false);
        router.refresh();
      }
    } catch {
      setResultMsg("Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#222222] px-3 py-1 text-xs font-medium text-white transition-colors hover:border-[#FF5416]"
      >
        <RefreshCw className="h-3 w-3" />
        <span>Re-process</span>
      </button>
      {resultMsg && (
        <span className="text-[11px] text-neutral-400">{resultMsg}</span>
      )}

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#151515] p-6 text-left">
            <h3 className="text-base font-semibold text-white">
              Re-process Failed Webhook?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-400">
              This will re-run entitlement/order processing for webhook{" "}
              <code className="text-neutral-200">{webhookEventId}</code> and log
              the action in the admin audit trail.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={loading}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReplay}
                disabled={loading}
                className="rounded-full bg-[#FF5416] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
              >
                {loading ? "Replaying..." : "Confirm Re-process"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
