"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  X,
} from "lucide-react";

export interface HomepageWallpaperOption {
  id: string;
  title: string;
  slug: string;
  categoryName: string;
  tierRequired: "FREE" | "STARTER" | "PRO";
  thumbnailUrl: string | null;
}

export interface HomepageCategoryOption {
  id: string;
  name: string;
  slug: string;
  publishedCount: number;
}

interface AdminHomepageSettingsCardProps {
  apiBasePath: string;
  initialHeroUrl: string | null;
  defaultHeroUrl: string;
  initialShowcaseIds: string[];
  initialCategorySlugs: string[];
  categories: HomepageCategoryOption[];
  publishedWallpapers: HomepageWallpaperOption[];
}

export function AdminHomepageSettingsCard({
  apiBasePath,
  initialHeroUrl,
  defaultHeroUrl,
  initialShowcaseIds,
  initialCategorySlugs,
  categories,
  publishedWallpapers,
}: AdminHomepageSettingsCardProps) {
  const router = useRouter();
  const [heroUrl, setHeroUrl] = useState<string | null>(initialHeroUrl);
  const [heroFile, setHeroFile] = useState<File | null>(null);
  const [heroLoading, setHeroLoading] = useState(false);
  const [heroStatus, setHeroStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const validIdSet = useMemo(
    () => new Set(publishedWallpapers.map((w) => w.id)),
    [publishedWallpapers]
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initialShowcaseIds.filter((id) => validIdSet.has(id)).slice(0, 6)
  );
  const [filterQuery, setFilterQuery] = useState("");
  const [showcaseLoading, setShowcaseLoading] = useState(false);
  const [showcaseStatus, setShowcaseStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const [categorySlot1, setCategorySlot1] = useState<string>(
    initialCategorySlugs[0] ?? ""
  );
  const [categorySlot2, setCategorySlot2] = useState<string>(
    initialCategorySlugs[1] ?? ""
  );
  const [categoryLoading, setCategoryLoading] = useState(false);
  const [categoryStatus, setCategoryStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  const wallpaperById = useMemo(
    () => new Map(publishedWallpapers.map((w) => [w.id, w])),
    [publishedWallpapers]
  );

  const selectedItems = selectedIds
    .map((id) => wallpaperById.get(id))
    .filter((w): w is HomepageWallpaperOption => Boolean(w));

  const filteredWallpapers = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return publishedWallpapers;
    return publishedWallpapers.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.categoryName.toLowerCase().includes(q) ||
        w.slug.toLowerCase().includes(q)
    );
  }, [filterQuery, publishedWallpapers]);

  async function handleHeroUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!heroFile) {
      setHeroStatus({
        type: "error",
        text: "Choose an image file first.",
      });
      return;
    }

    setHeroStatus(null);
    setHeroLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", heroFile);
      const res = await fetch(`${apiBasePath}/settings/homepage`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setHeroStatus({
          type: "error",
          text: data.error ?? "Failed to upload hero image.",
        });
        return;
      }
      setHeroUrl(data.heroImageUrl ?? null);
      setHeroFile(null);
      setHeroStatus({
        type: "ok",
        text: "Homepage hero background updated.",
      });
      router.refresh();
    } catch {
      setHeroStatus({ type: "error", text: "Network error uploading hero image." });
    } finally {
      setHeroLoading(false);
    }
  }

  async function handleResetHero() {
    setHeroStatus(null);
    setHeroLoading(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/homepage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_hero" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setHeroStatus({
          type: "error",
          text: data.error ?? "Failed to reset hero image.",
        });
        return;
      }
      setHeroUrl(null);
      setHeroFile(null);
      setHeroStatus({
        type: "ok",
        text: "Hero restored to default artwork.",
      });
      router.refresh();
    } catch {
      setHeroStatus({ type: "error", text: "Network error resetting hero." });
    } finally {
      setHeroLoading(false);
    }
  }

  function toggleWallpaper(id: string) {
    setShowcaseStatus(null);
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 6) {
        setShowcaseStatus({
          type: "error",
          text: "Maximum 6 homepage showcase artworks. Remove one first to swap.",
        });
        return prev;
      }
      return [...prev, id];
    });
  }

  function moveSelected(index: number, delta: -1 | 1) {
    setShowcaseStatus(null);
    setSelectedIds((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  }

  async function saveShowcase(idsToSave: string[]) {
    setShowcaseStatus(null);
    setShowcaseLoading(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/homepage`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "set_showcase",
          wallpaperIds: idsToSave,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setShowcaseStatus({
          type: "error",
          text: data.error ?? "Failed to save homepage showcase.",
        });
        return;
      }
      setSelectedIds(data.showcaseWallpaperIds ?? idsToSave);
      setShowcaseStatus({
        type: "ok",
        text:
          idsToSave.length > 0
            ? `Saved ${idsToSave.length} showcase artwork${idsToSave.length === 1 ? "" : "s"} to homepage.`
            : "Cleared custom order — homepage will display your latest published artworks automatically.",
      });
      router.refresh();
    } catch {
      setShowcaseStatus({
        type: "error",
        text: "Network error saving showcase.",
      });
    } finally {
      setShowcaseLoading(false);
    }
  }

  const activeHeroSrc = heroUrl || defaultHeroUrl;

  return (
    <section
      id="homepage-images"
      className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#1B1B1B] text-[#FF7038]">
            <ImageIcon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Homepage Visuals &amp; Showcase
            </h2>
            <p className="text-xs text-neutral-400">
              Upload a custom hero background and choose up to 6 published artworks featured on the homepage.
            </p>
          </div>
        </div>
        <span className="rounded-full border border-white/10 bg-[#1B1B1B] px-3 py-1 text-[11px] font-medium text-neutral-300">
          {selectedItems.length > 0
            ? `${selectedItems.length} pinned`
            : "Auto (newest 6)"}
        </span>
      </div>

      {/* Hero Banner Controls */}
      <div className="mt-5 grid gap-5 border-b border-white/[0.08] pb-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <div className="relative aspect-[16/9] overflow-hidden rounded-xl border border-white/10 bg-[#0B0B0B]">
            <img
              src={activeHeroSrc}
              alt="Homepage hero preview"
              className="h-full w-full object-cover"
            />
            <span className="absolute left-3 top-3 rounded-full border border-white/15 bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
              {heroUrl ? "Custom Hero" : "Default Hero"}
            </span>
          </div>
        </div>

        <form onSubmit={handleHeroUpload} className="space-y-3 lg:col-span-7">
          <div>
            <p className="text-xs font-semibold text-white">
              Hero Background Image
            </p>
            <p className="mt-1 text-xs text-neutral-400">
              Served cleanly without a preview watermark behind the main hero headline (recommended landscape 16:9 or wider, saved as WebP).
            </p>
          </div>

          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/tiff,image/avif"
            onChange={(e) => setHeroFile(e.target.files?.[0] ?? null)}
            className="block w-full rounded-xl border border-white/10 bg-[#0B0B0B] px-3 py-2 text-xs text-neutral-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#1E1E1E] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#2A2A2A]"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={heroLoading || !heroFile}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#FF672F] disabled:opacity-50"
            >
              {heroLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              Upload Hero Image
            </button>

            {heroUrl && (
              <button
                type="button"
                disabled={heroLoading}
                onClick={handleResetHero}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-[#1B1B1B] px-3.5 text-xs font-medium text-neutral-200 hover:border-white/30 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to Default
              </button>
            )}
          </div>

          {heroStatus && (
            <p
              className={`text-xs ${
                heroStatus.type === "ok" ? "text-emerald-400" : "text-red-400"
              }`}
            >
              {heroStatus.text}
            </p>
          )}
        </form>
      </div>

      {/* Homepage Showcase Picker */}
      <div className="mt-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Showcase Grid &amp; Selected Works Order
            </h3>
            <p className="mt-0.5 text-xs text-neutral-400">
              Slots #1–#3 also appear in “Selected Works”; all up to 6 slots fill the panoramic arc and sample preview grid. Leave empty to show your newest published artworks automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {publishedWallpapers.length > 0 && (
              <button
                type="button"
                disabled={showcaseLoading}
                onClick={() => {
                  setShowcaseStatus(null);
                  setSelectedIds(publishedWallpapers.slice(0, 6).map((w) => w.id));
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/15 bg-[#1B1B1B] px-3 text-xs font-medium text-neutral-200 hover:border-white/30"
              >
                <Sparkles className="h-3 w-3 text-[#FF7038]" />
                Auto-Fill Latest 6
              </button>
            )}
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={showcaseLoading}
                onClick={() => {
                  setShowcaseStatus(null);
                  setSelectedIds([]);
                }}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-[#1B1B1B] px-3 text-xs font-medium text-neutral-300 hover:border-white/30"
              >
                Clear Pins
              </button>
            )}
            <button
              type="button"
              disabled={showcaseLoading}
              onClick={() => saveShowcase(selectedIds)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#FF5416] px-3.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
            >
              {showcaseLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              Save Showcase
            </button>
          </div>
        </div>

        {showcaseStatus && (
          <p
            className={`text-xs ${
              showcaseStatus.type === "ok" ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {showcaseStatus.text}
          </p>
        )}

        {/* Selected Order Strip */}
        {selectedItems.length > 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {selectedItems.map((wp, idx) => (
              <div
                key={wp.id}
                className="flex items-center gap-3 rounded-xl border border-[#FF5416]/40 bg-[#1B1512] p-2.5"
              >
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF5416] text-[11px] font-bold text-white">
                  {idx + 1}
                </span>
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0B0B]">
                  {wp.thumbnailUrl && (
                    <img
                      src={wp.thumbnailUrl}
                      alt={wp.title}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">
                    {wp.title}
                  </p>
                  <p className="truncate text-[11px] text-neutral-400">
                    {idx < 3 ? "Hero Showcase + Trio" : "Showcase Grid"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSelected(idx, -1)}
                    aria-label="Move earlier"
                    className="rounded-md border border-white/10 p-1 text-neutral-300 hover:border-white/30 disabled:opacity-30"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === selectedItems.length - 1}
                    onClick={() => moveSelected(idx, 1)}
                    aria-label="Move later"
                    className="rounded-md border border-white/10 p-1 text-neutral-300 hover:border-white/30 disabled:opacity-30"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleWallpaper(wp.id)}
                    aria-label="Remove from showcase"
                    className="rounded-md border border-white/10 p-1 text-neutral-400 hover:border-red-500/40 hover:text-red-300"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Library Selector */}
        {publishedWallpapers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 bg-[#0F0F0F] p-5 text-xs text-neutral-400">
            No published wallpapers yet. Upload and publish wallpapers in{" "}
            <strong className="text-white">Library</strong> first — then pin up to 6 of them here.
          </div>
        ) : (
          <div className="space-y-3">
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter published library by title or category..."
              className="h-9 w-full max-w-sm rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-500"
            />
            <div className="grid max-h-80 grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
              {filteredWallpapers.map((wp) => {
                const slotIndex = selectedIds.indexOf(wp.id);
                const isSelected = slotIndex !== -1;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => toggleWallpaper(wp.id)}
                    className={`group relative overflow-hidden rounded-xl border text-left transition-all ${
                      isSelected
                        ? "border-[#FF5416] ring-1 ring-[#FF5416]"
                        : "border-white/10 bg-[#0F0F0F] hover:border-white/30"
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B0B0B]">
                      {wp.thumbnailUrl ? (
                        <img
                          src={wp.thumbnailUrl}
                          alt={wp.title}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center text-[11px] text-neutral-600">
                          No preview
                        </div>
                      )}
                      {isSelected && (
                        <span className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-[#FF5416] px-2 py-0.5 text-[10px] font-bold text-white shadow">
                          <Check className="h-2.5 w-2.5" />#{slotIndex + 1}
                        </span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="truncate text-[11px] font-medium text-white">
                        {wp.title}
                      </p>
                      <p className="truncate text-[10px] text-neutral-400">
                        {wp.categoryName} · {wp.tierRequired}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Featured Homepage Category Sections (2 Slots) */}
      <div className="mt-6 space-y-4 border-t border-white/[0.08] pt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Featured Category Sections (2 Slots)
            </h3>
            <p className="mt-0.5 text-xs text-neutral-400">
              Choose 2 categories to showcase directly on the homepage. Mobile visitors see vertical mobile previews and desktop visitors see main previews.
            </p>
          </div>
          <button
            type="button"
            disabled={categoryLoading}
            onClick={async () => {
              setCategoryStatus(null);
              if (
                categorySlot1 &&
                categorySlot2 &&
                categorySlot1 !== "__none__" &&
                categorySlot1 === categorySlot2
              ) {
                setCategoryStatus({
                  type: "error",
                  text: "Please pick two different categories for Section #1 and Section #2.",
                });
                return;
              }
              setCategoryLoading(true);
              try {
                const res = await fetch(`${apiBasePath}/settings/homepage`, {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "set_categories",
                    categorySlugs: [categorySlot1, categorySlot2],
                  }),
                });
                const data = await res.json();
                if (!res.ok) {
                  setCategoryStatus({
                    type: "error",
                    text: data.error ?? "Failed to update homepage categories.",
                  });
                  return;
                }
                setCategoryStatus({
                  type: "ok",
                  text: "Saved homepage category sections.",
                });
                router.refresh();
              } catch {
                setCategoryStatus({
                  type: "error",
                  text: "Network error saving homepage categories.",
                });
              } finally {
                setCategoryLoading(false);
              }
            }}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#FF5416] px-3.5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
          >
            {categoryLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            Save Category Sections
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Category Section #1
            </label>
            <select
              value={categorySlot1}
              onChange={(e) => setCategorySlot1(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            >
              <option value="">Auto (first active category)</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name} ({cat.publishedCount} artworks)
                </option>
              ))}
              <option value="__none__">Hidden</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-neutral-300">
              Category Section #2
            </label>
            <select
              value={categorySlot2}
              onChange={(e) => setCategorySlot2(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            >
              <option value="">Auto (next active category)</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.name} ({cat.publishedCount} artworks)
                </option>
              ))}
              <option value="__none__">Hidden</option>
            </select>
          </div>
        </div>

        {categoryStatus && (
          <p
            className={`text-xs ${
              categoryStatus.type === "ok" ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {categoryStatus.text}
          </p>
        )}
      </div>
    </section>
  );
}
