"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function AdminOrderActions({
  orderId,
  status,
  apiBasePath,
}: {
  orderId: string;
  status: string;
  apiBasePath: string;
}) {
  const router = useRouter();
  const [confirmKind, setConfirmKind] = useState<
    "resend" | "refund" | null
  >(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");

  async function confirmAction() {
    if (!confirmKind) return;
    setBusy(true);
    setFeedback("");
    try {
      const endpoint =
        confirmKind === "resend"
          ? `${apiBasePath}/orders/${encodeURIComponent(orderId)}/resend-email`
          : `${apiBasePath}/orders/${encodeURIComponent(orderId)}/mark-refunded`;

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error ?? "Action failed.");
      } else {
        setConfirmKind(null);
        setFeedback(
          confirmKind === "resend" ? "Email resent." : "Marked refunded."
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  const normalizedStatus = status.toUpperCase();

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {normalizedStatus === "PAID" && (
        <>
          <button
            type="button"
            onClick={() => setConfirmKind("resend")}
            className="rounded-full border border-white/15 bg-[#1B1B1B] px-2.5 py-1 text-[11px] text-neutral-200 hover:border-[#FF5416]"
          >
            Resend Email
          </button>
          <button
            type="button"
            onClick={() => setConfirmKind("refund")}
            className="rounded-full border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] text-red-300 hover:bg-red-500/20"
          >
            Mark Refunded
          </button>
        </>
      )}
      {feedback && (
        <span className="text-[11px] text-neutral-400">{feedback}</span>
      )}

      {confirmKind && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:px-4"
        >
          <div className="w-full max-w-sm rounded-t-3xl border border-white/15 bg-[#151515] px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-left sm:rounded-2xl sm:p-6">
            <h3 className="text-base font-semibold text-white">
              {confirmKind === "resend"
                ? "Resend Confirmation Email?"
                : "Mark Order Refunded (Record Only)?"}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-400">
              {confirmKind === "resend"
                ? `Re-send the membership confirmation email for order ${orderId}.`
                : `Marks order ${orderId} as REFUNDED and applies REFUND_POLICY. Actual money must be refunded in Dodo Payments or Razorpay's dashboard.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmKind(null)}
                disabled={busy}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmAction}
                disabled={busy}
                className="rounded-full bg-[#FF5416] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
              >
                {busy ? "Processing..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
