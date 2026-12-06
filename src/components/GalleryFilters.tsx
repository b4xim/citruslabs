"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search, Smartphone, X } from "lucide-react";
import { ColorFamily, Orientation, WallpaperTier } from "@prisma/client";
import { COLOR_FAMILY_META } from "@/lib/constants";

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
}

interface GalleryFiltersProps {
  categories: CategoryOption[];
  basePath?: string;
  hideMobileFilter?: boolean;
}

const COLOR_OPTIONS = Object.entries(COLOR_FAMILY_META) as Array<
  [ColorFamily, { label: string; swatch: string }]
>;

export function GalleryFilters({
  categories,
  basePath = "/gallery",
  hideMobileFilter = false,
}: GalleryFiltersProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get("q") ?? "");

  const activeCategory = searchParams.get("category") ?? "";
  const activeColor = searchParams.get("color") ?? "";
  const activeTier = searchParams.get("tier") ?? "";
  const activeOrientation = searchParams.get("orientation") ?? "";
  const activeSort = searchParams.get("sort") ?? "newest";
  const mobileOnly = searchParams.get("mobile") === "1";

  function updateParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    const qs = params.toString();
    router.push(qs ? `${basePath}?${qs}` : basePath);
  }

  function clearAll() {
    setSearchInput("");
    router.push(basePath);
  }

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    updateParam("q", searchInput.trim());
  }

  const hasFilters = Boolean(
    activeCategory ||
      activeColor ||
      activeTier ||
      activeOrientation ||
      (!hideMobileFilter && mobileOnly) ||
      searchParams.get("q")
  );

  return (
    <div className="space-y-5 rounded-[24px] border border-white/[0.08] bg-[#141414] p-5 sm:p-6">
      <div className="grid gap-3 md:grid-cols-12">
        <form onSubmit={handleSearchSubmit} className="relative md:col-span-5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by title or tag (e.g. impasto, mist)..."
            className="h-11 w-full rounded-full border border-white/10 bg-[#0B0B0B] pl-10 pr-20 text-sm text-white placeholder:text-neutral-500 focus:border-[#FF5416] focus:outline-none"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-[#222222] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#FF5416]"
          >
            Search
          </button>
        </form>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:col-span-7">
          <select
            aria-label="Filter by category"
            value={activeCategory}
            onChange={(e) => updateParam("category", e.target.value)}
            className="h-11 rounded-full border border-white/10 bg-[#0B0B0B] px-4 text-xs font-medium text-neutral-200 focus:border-[#FF5416] focus:outline-none"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.slug}>
                {cat.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by tier"
            value={activeTier}
            onChange={(e) => updateParam("tier", e.target.value)}
            className="h-11 rounded-full border border-white/10 bg-[#0B0B0B] px-4 text-xs font-medium text-neutral-200 focus:border-[#FF5416] focus:outline-none"
          >
            <option value="">All Tiers</option>
            <option value={WallpaperTier.FREE}>Free Sample</option>
            <option value={WallpaperTier.STARTER}>Starter</option>
            <option value={WallpaperTier.PRO}>Pro Vault</option>
          </select>

          <select
            aria-label="Filter by orientation"
            value={activeOrientation}
            onChange={(e) => updateParam("orientation", e.target.value)}
            className="h-11 rounded-full border border-white/10 bg-[#0B0B0B] px-4 text-xs font-medium text-neutral-200 focus:border-[#FF5416] focus:outline-none"
          >
            <option value="">All Orientations</option>
            <option value={Orientation.LANDSCAPE}>Landscape</option>
            <option value={Orientation.ULTRAWIDE}>Ultrawide</option>
            <option value={Orientation.PORTRAIT}>Portrait</option>
            <option value={Orientation.SQUARE}>Square</option>
          </select>

          <select
            aria-label="Sort artworks"
            value={activeSort}
            onChange={(e) => updateParam("sort", e.target.value)}
            className="h-11 rounded-full border border-white/10 bg-[#0B0B0B] px-4 text-xs font-medium text-neutral-200 focus:border-[#FF5416] focus:outline-none"
          >
            <option value="newest">Newest First</option>
            <option value="oldest">Oldest First</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
      </div>

      {/* Colour Family Swatches & Mobile Edition Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.06] pt-4">
        <div className="flex flex-wrap items-center gap-2">
          {!hideMobileFilter && (
            <button
              type="button"
              onClick={() => updateParam("mobile", mobileOnly ? "" : "1")}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-all ${
                mobileOnly
                  ? "border-[#FF5416] bg-[#FF5416] text-white"
                  : "border-white/10 bg-[#0B0B0B] text-neutral-300 hover:border-white/25 hover:text-white"
              }`}
            >
              <Smartphone className="h-3 w-3" />
              <span>Mobile Only</span>
            </button>
          )}
          <span className="mr-1 text-xs font-medium text-neutral-400">
            Colour:
          </span>
          {COLOR_OPTIONS.map(([key, meta]) => {
            const selected = activeColor === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => updateParam("color", selected ? "" : key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-all ${
                  selected
                    ? "border-[#FF5416] bg-[#FF5416]/15 text-white"
                    : "border-white/10 bg-[#0B0B0B] text-neutral-400 hover:border-white/25 hover:text-neutral-200"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/25"
                  style={{ backgroundColor: meta.swatch }}
                />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>

        {hasFilters && (
          <button
            type="button"
            onClick={clearAll}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#FF7038] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}
      </div>
    </div>
  );
}
