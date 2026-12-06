"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

interface DeleteWallpaperButtonProps {
  wallpaperId: string;
  title: string;
  apiBasePath: string;
}

export function DeleteWallpaperButton({
  wallpaperId,
  title,
  apiBasePath,
}: DeleteWallpaperButtonProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function confirmDelete() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch(
        `${apiBasePath}/wallpapers/${encodeURIComponent(wallpaperId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "Failed to delete wallpaper.");
        return;
      }
      setConfirmOpen(false);
      router.refresh();
    } catch {
      setError("Network error while deleting wallpaper.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError("");
          setConfirmOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-medium text-red-300 transition-colors hover:border-red-400/60 hover:bg-red-500/20 hover:text-red-200"
      >
        <Trash2 className="h-3 w-3" />
        Delete
      </button>

      {confirmOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-2xl border border-white/15 bg-[#151515] p-6 text-left shadow-2xl">
            <h3 className="text-base font-semibold text-white">
              Delete Wallpaper Permanently?
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-neutral-400">
              Deleting <strong className="text-white">&ldquo;{title}&rdquo;</strong>{" "}
              permanently removes the artwork, all 5 resolution files, its
              watermarked previews, and any homepage showcase pin. This cannot
              be undone.
            </p>
            {error && (
              <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                disabled={busy}
                className="rounded-full border border-white/15 px-4 py-1.5 text-xs text-neutral-300 hover:text-white disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={busy}
                className="rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
              >
                {busy ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
