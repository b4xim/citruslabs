"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { MembershipTier } from "@prisma/client";

export function AdminUserEntitlementActions({
  userId,
  userEmail,
  apiBasePath,
}: {
  userId: string;
  userEmail: string;
  apiBasePath: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<{
    action: "grant" | "revoke";
    tier: MembershipTier;
  } | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function execute() {
    if (!pending) return;
    setBusy(true);
    setMessage("");
    try {
      const res = await fetch(
        `${apiBasePath}/users/${encodeURIComponent(userId)}/entitlement`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: pending.action,
            tier: pending.tier,
            reason: reason.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error ?? "Action failed.");
      } else {
        setPending(null);
        setReason("");
        setMessage(
          `${pending.action === "grant" ? "Granted" : "Revoked"} ${pending.tier}.`
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(["STARTER", "PRO"] as const).map((tier) => (
          <div key={tier} className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPending({ action: "grant", tier })}
              className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
            >
              Grant {tier}
            </button>
            <button
              type="button"
              onClick={() => setPending({ action: "revoke", tier })}
              className="rounded-full border border-red-500/35 bg-red-500/10 px-3 py-1.5 text-xs font-medium text-red-300 hover:bg-red-500/20"
            >
              Revoke {tier}
            </button>
          </div>
        ))}
      </div>

      {message && <p className="text-xs text-neutral-300">{message}</p>}

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:px-4"
        >
          <div className="w-full max-w-sm rounded-t-3xl border border-white/15 bg-[#151515] px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6">
            <h3 className="text-base font-semibold text-white">
              {pending.action === "grant" ? "Grant" : "Revoke"} {pending.tier}?
            </h3>
            <p className="mt-2 text-xs text-neutral-400">
              Account: <span className="text-white">{userEmail}</span>. This
              action is audited.
            </p>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Optional reason for audit log..."
              className="mt-4 h-10 w-full rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPending(null)}
                disabled={busy}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={execute}
                disabled={busy}
                className="rounded-full bg-[#FF5416] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
              >
                {busy ? "Applying..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
