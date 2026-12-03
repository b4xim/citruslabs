"use client";

import { useState } from "react";
import { Heart } from "lucide-react";

export function FavouriteButton({
  wallpaperId,
  initialFavourited,
}: {
  wallpaperId: string;
  initialFavourited: boolean;
}) {
  const [favourited, setFavourited] = useState(initialFavourited);
  const [busy, setBusy] = useState(false);

  async function toggle(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const prev = favourited;
    setFavourited(!prev);

    try {
      const res = await fetch("/api/favourites/toggle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ wallpaperId }),
      });
      if (!res.ok) {
        setFavourited(prev);
      } else {
        const data = await res.json();
        setFavourited(Boolean(data.favourited));
      }
    } catch {
      setFavourited(prev);
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={favourited ? "Remove from favourites" : "Save to favourites"}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
        favourited
          ? "border-[#FF5416] bg-[#FF5416] text-white"
          : "border-white/20 bg-black/55 text-neutral-200 hover:border-[#FF5416] hover:text-white"
      }`}
    >
      <Heart className={`h-3.5 w-3.5 ${favourited ? "fill-current" : ""}`} />
    </button>
  );
}
