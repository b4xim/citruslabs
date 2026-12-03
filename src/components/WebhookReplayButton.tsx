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
        onClick={handleReplay}
        disabled={loading}
        className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#222222] px-3 py-1 text-xs font-medium text-white transition-colors hover:border-[#FF5416] disabled:opacity-50"
      >
        <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
        <span>{loading ? "Replaying..." : "Re-process"}</span>
      </button>
      {resultMsg && (
        <span className="text-[11px] text-neutral-400">{resultMsg}</span>
      )}
    </div>
  );
}
