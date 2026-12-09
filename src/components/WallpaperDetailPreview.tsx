"use client";

import { Monitor, Smartphone } from "lucide-react";
import { useState } from "react";

interface WallpaperDetailPreviewProps {
  title: string;
  dominantHex: string;
  desktopUrl: string | null;
  mobileUrl: string | null;
  initialView?: "desktop" | "mobile";
}

export function WallpaperDetailPreview({
  title,
  dominantHex,
  desktopUrl,
  mobileUrl,
  initialView = "desktop",
}: WallpaperDetailPreviewProps) {
  const hasSeparateMobile = Boolean(mobileUrl);
  const [view, setView] = useState<"desktop" | "mobile">(
    initialView === "mobile" && hasSeparateMobile ? "mobile" : "desktop"
  );

  const activeUrl =
    view === "mobile" && mobileUrl ? mobileUrl : desktopUrl ?? mobileUrl;

  return (
    <div>
      {hasSeparateMobile && (
        <div className="mb-3 inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#141414] p-1 text-xs">
          <button
            type="button"
            onClick={() => setView("desktop")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-colors ${
              view === "desktop"
                ? "bg-[#FF5416] text-white"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            Desktop Preview
          </button>
          <button
            type="button"
            onClick={() => setView("mobile")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-medium transition-colors ${
              view === "mobile"
                ? "bg-[#FF5416] text-white"
                : "text-neutral-300 hover:text-white"
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            Mobile Preview
          </button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-[26px] border border-white/10 bg-[#141414]">
        {activeUrl ? (
          <img
            src={activeUrl}
            alt={`${title} — watermarked ${view} preview`}
            className={
              view === "mobile" && hasSeparateMobile
                ? "mx-auto max-h-[680px] w-auto object-contain"
                : "h-auto w-full object-cover"
            }
          />
        ) : (
          <div
            className="aspect-[16/10] w-full"
            style={{
              background: `linear-gradient(135deg, #161616 0%, ${dominantHex} 60%, #0b0b0b 100%)`,
            }}
          />
        )}
      </div>
    </div>
  );
}
