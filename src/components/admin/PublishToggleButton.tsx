"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function PublishToggleButton({
  wallpaperId,
  title,
  published,
  apiBasePath,
}: {
  wallpaperId: string;
  title: string;
  published: boolean;
  apiBasePath: string;
}) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function confirmToggle() {
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBasePath}/wallpapers/${encodeURIComponent(wallpaperId)}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ published: !published }),
        }
      );
      if (res.ok) {
        setConfirmOpen(false);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setConfirmOpen(true)}
        className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
          published
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300 hover:border-red-400/50 hover:text-red-300"
            : "border-white/15 bg-[#1B1B1B] text-neutral-300 hover:border-[#FF5416] hover:text-white"
        }`}
      >
        {published ? "Published" : "Unpublished"}
      </button>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#151515] p-6 text-left">
            <h3 className="text-base font-semibold text-white">
              {published ? "Unpublish Wallpaper?" : "Publish Wallpaper?"}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-400">
              {published
                ? `Unpublishing "${title}" removes it from the public gallery and member vault immediately.`
                : `Publishing "${title}" makes it live across the gallery and vault.`}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmToggle}
                disabled={busy}
                className="rounded-full bg-[#FF5416] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
              >
                {busy
                  ? "Saving..."
                  : published
                  ? "Confirm Unpublish"
                  : "Confirm Publish"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
