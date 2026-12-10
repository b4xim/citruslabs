import Link from "next/link";
import { Lock, Smartphone, Sparkles } from "lucide-react";
import { PublicWallpaperSummary } from "@/lib/catalog";

interface WallpaperCardProps {
  wallpaper: PublicWallpaperSummary;
  aspect?: "landscape" | "portrait";
  preferMobilePreview?: boolean;
}

const TIER_BADGE: Record<
  PublicWallpaperSummary["tierRequired"],
  { label: string; locked: boolean; className: string }
> = {
  FREE: {
    label: "Free Sample",
    locked: false,
    className: "bg-white/10 text-white border-white/15",
  },
  STARTER: {
    label: "Starter",
    locked: true,
    className: "bg-black/65 text-neutral-200 border-white/15",
  },
  PRO: {
    label: "Pro Vault",
    locked: true,
    className: "bg-[#FF5416]/90 text-white border-[#FF7038]/50",
  },
};

export function WallpaperCard({
  wallpaper,
  aspect = "landscape",
  preferMobilePreview = false,
}: WallpaperCardProps) {
  const badge = TIER_BADGE[wallpaper.tierRequired];
  const hasCustomMobile = Boolean(
    wallpaper.mobilePreviewUrl || wallpaper.mobileThumbnailUrl
  );
  const imgSrc = preferMobilePreview
    ? aspect === "portrait"
      ? (wallpaper.mobilePreviewUrl ??
        wallpaper.mobileThumbnailUrl ??
        wallpaper.previewUrl ??
        wallpaper.thumbnailUrl)
      : (wallpaper.mobileThumbnailUrl ??
        wallpaper.mobilePreviewUrl ??
        wallpaper.thumbnailUrl ??
        wallpaper.previewUrl)
    : aspect === "portrait"
      ? (wallpaper.previewUrl ?? wallpaper.thumbnailUrl)
      : (wallpaper.thumbnailUrl ?? wallpaper.previewUrl);

  const detailHref =
    preferMobilePreview && hasCustomMobile
      ? `/gallery/${wallpaper.slug}?view=mobile`
      : `/gallery/${wallpaper.slug}`;

  return (
    <Link
      href={detailHref}
      className="group flex flex-col overflow-hidden rounded-[22px] border border-white/[0.08] bg-[#151515] transition-all duration-300 hover:-translate-y-1 hover:border-white/20"
    >
      <div
        className={`relative w-full overflow-hidden bg-[#101010] ${
          aspect === "portrait" ? "aspect-[9/16]" : "aspect-[4/3]"
        }`}
      >
        {imgSrc ? (
          <img
            src={imgSrc}
            alt={`${wallpaper.title} — watermarked oil-painting preview`}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `linear-gradient(135deg, #161616 0%, ${wallpaper.dominantHex} 60%, #0b0b0b 100%)`,
            }}
          />
        )}

        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25" />

        <div className="absolute left-3.5 top-3.5 flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium backdrop-blur-md ${badge.className}`}
          >
            {badge.locked ? (
              <Lock className="h-3 w-3" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            {badge.label}
          </span>
          {(wallpaper.mobileOnly || hasCustomMobile) && (
            <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-[11px] font-medium text-neutral-200 backdrop-blur-md">
              <Smartphone className="h-3 w-3 text-[#FF7038]" />
              Mobile
            </span>
          )}
        </div>

        <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-end justify-between gap-2">
          <div>
            <p className="line-clamp-1 text-[11px] font-medium text-[#FF7038]">
              {wallpaper.categories && wallpaper.categories.length > 1
                ? wallpaper.categories.map((c) => c.name).join(" · ")
                : wallpaper.category.name}
            </p>
            <h3 className="mt-0.5 line-clamp-1 text-base font-semibold tracking-tight text-white">
              {wallpaper.title}
            </h3>
          </div>
          <span
            title={`Dominant pigment ${wallpaper.dominantHex}`}
            className="h-4 w-4 shrink-0 rounded-full border border-white/30"
            style={{ backgroundColor: wallpaper.dominantHex }}
          />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 px-4 py-3 text-xs text-neutral-400">
        <span>{wallpaper.variants.length} device sizes</span>
        <span className="text-neutral-300 transition-colors group-hover:text-[#FF5416]">
          {badge.locked ? "Preview & Unlock →" : "View Preview →"}
        </span>
      </div>
    </Link>
  );
}
