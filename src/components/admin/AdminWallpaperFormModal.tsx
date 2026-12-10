"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Loader2, Pencil, Upload, X } from "lucide-react";

export interface EditableWallpaperRow {
  id: string;
  title: string;
  slug: string;
  description: string;
  categoryName: string;
  additionalCategories?: string[];
  tags: string[];
  tierRequired: "FREE" | "STARTER" | "PRO";
  orientation: "LANDSCAPE" | "ULTRAWIDE" | "PORTRAIT" | "SQUARE";
  published: boolean;
  mobileOnly?: boolean;
  thumbnailUrl: string | null;
  mobileThumbnailUrl?: string | null;
}

interface AdminWallpaperFormModalProps {
  apiBasePath: string;
  categories: string[];
  suggestedTags: string[];
  mode: "create" | "edit";
  initial?: EditableWallpaperRow;
}

function slugifyClient(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function AdminWallpaperFormButton({
  apiBasePath,
  categories,
  suggestedTags,
  mode,
  initial,
}: AdminWallpaperFormModalProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [slugTouched, setSlugTouched] = useState(mode === "edit");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [useNewCategory, setUseNewCategory] = useState(
    categories.length === 0
  );
  const [selectedCategory, setSelectedCategory] = useState(
    initial?.categoryName ?? categories[0] ?? ""
  );
  const [newCategoryName, setNewCategoryName] = useState("");
  const [additionalCategories, setAdditionalCategories] = useState<string[]>(
    initial?.additionalCategories ?? []
  );
  const [newAdditionalCategory, setNewAdditionalCategory] = useState("");
  const [tagsInput, setTagsInput] = useState(
    initial?.tags.join(", ") ?? ""
  );
  const [tierRequired, setTierRequired] = useState<"FREE" | "STARTER" | "PRO">(
    initial?.tierRequired ?? "PRO"
  );
  const [orientation, setOrientation] = useState<string>(
    mode === "edit" && initial?.orientation ? initial.orientation : "AUTO"
  );
  const [format, setFormat] = useState<"jpg" | "png">("jpg");
  const [published, setPublished] = useState<boolean>(
    initial?.published ?? true
  );
  const [mobileOnly, setMobileOnly] = useState<boolean>(
    initial?.mobileOnly ?? false
  );
  const [file, setFile] = useState<File | null>(null);
  const [previewObjectUrl, setPreviewObjectUrl] = useState<string | null>(null);
  const [mobileFile, setMobileFile] = useState<File | null>(null);
  const [mobilePreviewObjectUrl, setMobilePreviewObjectUrl] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    return () => {
      if (previewObjectUrl) {
        URL.revokeObjectURL(previewObjectUrl);
      }
      if (mobilePreviewObjectUrl) {
        URL.revokeObjectURL(mobilePreviewObjectUrl);
      }
    };
  }, [previewObjectUrl, mobilePreviewObjectUrl]);

  function resetFormForOpen() {
    setTitle(initial?.title ?? "");
    setSlug(initial?.slug ?? "");
    setSlugTouched(mode === "edit");
    setDescription(initial?.description ?? "");
    const knownCategory = initial?.categoryName
      ? categories.includes(initial.categoryName)
      : categories.length > 0;
    setUseNewCategory(!knownCategory);
    setSelectedCategory(initial?.categoryName ?? categories[0] ?? "");
    setNewCategoryName("");
    setAdditionalCategories(initial?.additionalCategories ?? []);
    setNewAdditionalCategory("");
    setTagsInput(initial?.tags.join(", ") ?? "");
    setTierRequired(initial?.tierRequired ?? "PRO");
    setOrientation(
      mode === "edit" && initial?.orientation ? initial.orientation : "AUTO"
    );
    setFormat("jpg");
    setPublished(initial?.published ?? true);
    setMobileOnly(initial?.mobileOnly ?? false);
    setFile(null);
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
    setMobileFile(null);
    if (mobilePreviewObjectUrl) {
      URL.revokeObjectURL(mobilePreviewObjectUrl);
      setMobilePreviewObjectUrl(null);
    }
    setError("");
    setOpen(true);
  }

  function handleTitleChange(val: string) {
    setTitle(val);
    if (!slugTouched) {
      setSlug(slugifyClient(val));
    }
  }

  function handleFileChange(nextFile: File | null) {
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      setPreviewObjectUrl(null);
    }
    setFile(nextFile);
    if (nextFile) {
      setPreviewObjectUrl(URL.createObjectURL(nextFile));
      if (mode === "create" && !title.trim()) {
        const baseName = nextFile.name
          .replace(/\.[^.]+$/, "")
          .replace(/[-_]+/g, " ")
          .replace(/\b\w/g, (c) => c.toUpperCase());
        handleTitleChange(baseName);
      }
    }
  }

  function handleMobileFileChange(nextFile: File | null) {
    if (mobilePreviewObjectUrl) {
      URL.revokeObjectURL(mobilePreviewObjectUrl);
      setMobilePreviewObjectUrl(null);
    }
    setMobileFile(nextFile);
    if (nextFile) {
      setMobilePreviewObjectUrl(URL.createObjectURL(nextFile));
    }
  }

  function toggleAdditionalCategory(catName: string) {
    const lower = catName.trim().toLowerCase();
    if (!lower) return;
    setAdditionalCategories((prev) => {
      const exists = prev.some((c) => c.trim().toLowerCase() === lower);
      return exists
        ? prev.filter((c) => c.trim().toLowerCase() !== lower)
        : [...prev, catName.trim()];
    });
  }

  function handleAddCustomAdditionalCategory() {
    const trimmed = newAdditionalCategory.trim();
    if (!trimmed) return;
    const primaryLower = (useNewCategory ? newCategoryName : selectedCategory)
      .trim()
      .toLowerCase();
    if (trimmed.toLowerCase() === primaryLower) {
      setNewAdditionalCategory("");
      return;
    }
    setAdditionalCategories((prev) => {
      if (prev.some((c) => c.trim().toLowerCase() === trimmed.toLowerCase())) {
        return prev;
      }
      return [...prev, trimmed];
    });
    setNewAdditionalCategory("");
  }

  function toggleSuggestedTag(tag: string) {
    const current = tagsInput
      .split(/[;|,]/)
      .map((t) => t.trim())
      .filter(Boolean);
    const exists = current.some((t) => t.toLowerCase() === tag.toLowerCase());
    const next = exists
      ? current.filter((t) => t.toLowerCase() !== tag.toLowerCase())
      : [...current, tag];
    setTagsInput(next.join(", "));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (mode === "create" && !file) {
      setError("Please select an artwork image to upload.");
      return;
    }

    const resolvedCategory = useNewCategory
      ? newCategoryName.trim()
      : selectedCategory.trim();
    if (!resolvedCategory) {
      setError("Please select or enter a category.");
      return;
    }

    setLoading(true);
    try {
      const primaryLower = resolvedCategory.toLowerCase();
      const filteredAdditional = additionalCategories.filter(
        (c) => c.trim() && c.trim().toLowerCase() !== primaryLower
      );

      const formData = new FormData();
      formData.append("title", title.trim());
      if (slug.trim()) formData.append("slug", slug.trim());
      formData.append("description", description.trim());
      formData.append("categoryName", resolvedCategory);
      formData.append(
        "additionalCategories",
        JSON.stringify(filteredAdditional)
      );
      formData.append("tags", tagsInput);
      formData.append("tierRequired", tierRequired);
      formData.append("orientation", orientation);
      formData.append("format", format);
      formData.append("published", String(published));
      formData.append("mobileOnly", String(mobileOnly));
      if (file) {
        formData.append("file", file);
      }
      if (mobileFile && !mobileOnly) {
        formData.append("mobileFile", mobileFile);
      }

      const endpoint =
        mode === "create"
          ? `${apiBasePath}/wallpapers`
          : `${apiBasePath}/wallpapers/${initial!.id}`;
      const res = await fetch(endpoint, {
        method: mode === "create" ? "POST" : "PATCH",
        body: formData,
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to save wallpaper.");
        return;
      }

      setOpen(false);
      router.refresh();
    } catch {
      setError("Network error while saving wallpaper.");
    } finally {
      setLoading(false);
    }
  }

  const activePreviewSrc = previewObjectUrl ?? initial?.thumbnailUrl ?? null;
  const activeMobilePreviewSrc =
    mobilePreviewObjectUrl ?? initial?.mobileThumbnailUrl ?? null;

  return (
    <>
      {mode === "create" ? (
        <button
          type="button"
          onClick={resetFormForOpen}
          className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#FF672F] sm:flex-initial"
        >
          <Upload className="h-3.5 w-3.5" />
          Upload Wallpaper
        </button>
      ) : (
        <button
          type="button"
          onClick={resetFormForOpen}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-full border border-white/15 bg-[#181818] px-3 py-1 text-[11px] font-medium text-neutral-200 transition-colors hover:border-[#FF5416]/60 hover:text-white"
        >
          <Pencil className="h-3 w-3" />
          Edit
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-white/15 bg-[#151515] text-left shadow-2xl sm:rounded-2xl">
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-white/10 px-5 py-4 sm:px-6">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#FF7038]">
                  {mode === "create" ? "New Artwork" : "Edit Artwork"}
                </p>
                <h2 className="mt-1 text-lg font-semibold text-white">
                  {mode === "create"
                    ? "Upload Wallpaper & Details"
                    : `Edit “${initial?.title}”`}
                </h2>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => setOpen(false)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 text-neutral-400 hover:border-white/25 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex min-h-0 flex-1 flex-col"
            >
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
              {/* Image upload & preview */}
              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  {mode === "create"
                    ? "Master Artwork File (JPEG, PNG, WebP, TIFF, AVIF · max 50 MB)"
                    : "Replace Master Artwork (optional — leave empty to edit text & metadata only)"}
                </label>

                <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center">
                  <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/20 bg-[#0B0B0B] px-4 py-5 text-center transition-colors hover:border-[#FF5416]/70">
                    <ImagePlus className="h-5 w-5 text-[#FF7038]" />
                    <span className="mt-2 text-xs font-medium text-white">
                      {file ? file.name : "Choose artwork image"}
                    </span>
                    <span className="mt-1 text-[11px] text-neutral-500">
                      {file
                        ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · generates 5 device crops + watermarked previews`
                        : "Automatically resizes 4K Desktop, Ultrawide, Phone, iPad & Lock Screen"}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/tiff,image/avif"
                      onChange={(e) =>
                        handleFileChange(e.target.files?.[0] ?? null)
                      }
                      className="sr-only"
                    />
                  </label>

                  {activePreviewSrc && (
                    <div className="h-28 w-40 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0B0B0B]">
                      <img
                        src={activePreviewSrc}
                        alt="Artwork preview"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Optional Separate Mobile Artwork */}
              {!mobileOnly && (
                <div>
                  <label className="block text-xs font-medium text-neutral-300">
                    Separate Mobile Artwork (optional — leave empty to auto-resize from main artwork)
                  </label>

                  <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-center">
                    <label className="flex flex-1 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-white/15 bg-[#0B0B0B] px-4 py-4 text-center transition-colors hover:border-[#FF5416]/70">
                      <ImagePlus className="h-4 w-4 text-[#FF7038]" />
                      <span className="mt-1.5 text-xs font-medium text-white">
                        {mobileFile
                          ? mobileFile.name
                          : initial?.mobileThumbnailUrl
                          ? "Replace separate mobile image"
                          : "Choose vertical mobile image (optional)"}
                      </span>
                      <span className="mt-1 text-[11px] text-neutral-500">
                        {mobileFile
                          ? `${(mobileFile.size / (1024 * 1024)).toFixed(2)} MB · used for Phone 4K, Lock Screen & mobile preview`
                          : "Used for Phone 4K (9:16), Lock Screen, and /mobile preview"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/tiff,image/avif"
                        onChange={(e) =>
                          handleMobileFileChange(e.target.files?.[0] ?? null)
                        }
                        className="sr-only"
                      />
                    </label>

                    {activeMobilePreviewSrc && (
                      <div className="h-28 w-16 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0B0B0B]">
                        <img
                          src={activeMobilePreviewSrc}
                          alt="Mobile artwork preview"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Title & Slug */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="wp-title"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    Title *
                  </label>
                  <input
                    id="wp-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => handleTitleChange(e.target.value)}
                    placeholder="e.g. Golden Mesa Horizon"
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="wp-slug"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    URL Slug
                  </label>
                  <input
                    id="wp-slug"
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value);
                    }}
                    placeholder="golden-mesa-horizon"
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 font-mono text-xs text-neutral-200 placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                  />
                </div>
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="wp-desc"
                  className="block text-xs font-medium text-neutral-300"
                >
                  Description / Artwork Story
                </label>
                <textarea
                  id="wp-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe brushstrokes, colour palette, and mood shown on the artwork detail page..."
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0B0B] p-3 text-xs leading-relaxed text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                />
              </div>

              {/* Primary Category & Tier */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-neutral-300">
                      Primary Category *
                    </label>
                    {categories.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setUseNewCategory((prev) => !prev)}
                        className="text-[11px] font-medium text-[#FF7038] hover:underline"
                      >
                        {useNewCategory
                          ? "Pick existing"
                          : "+ New category"}
                      </button>
                    )}
                  </div>
                  {useNewCategory ? (
                    <input
                      type="text"
                      required
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      placeholder="e.g. Atmospheric Landscapes"
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                    />
                  ) : (
                    <select
                      value={selectedCategory}
                      onChange={(e) => setSelectedCategory(e.target.value)}
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="wp-tier"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    Access Tier *
                  </label>
                  <select
                    id="wp-tier"
                    value={tierRequired}
                    onChange={(e) =>
                      setTierRequired(
                        e.target.value as "FREE" | "STARTER" | "PRO"
                      )
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                  >
                    <option value="FREE">FREE (Public Sample)</option>
                    <option value="STARTER">STARTER (Starter + Pro)</option>
                    <option value="PRO">PRO (Pro Vault Only)</option>
                  </select>
                </div>
              </div>

              {/* Additional Categories (multi-category support) */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#101010] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-neutral-300">
                    Additional Categories (optional)
                  </label>
                  <span className="text-[11px] text-neutral-500">
                    Assign artwork to multiple categories
                  </span>
                </div>

                {(() => {
                  const primaryLower = (
                    useNewCategory ? newCategoryName : selectedCategory
                  )
                    .trim()
                    .toLowerCase();
                  const optionSet = Array.from(
                    new Set([...categories, ...additionalCategories])
                  ).filter((c) => c.trim().toLowerCase() !== primaryLower);

                  return (
                    optionSet.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {optionSet.map((cat) => {
                          const selected = additionalCategories.some(
                            (a) => a.trim().toLowerCase() === cat.toLowerCase()
                          );
                          return (
                            <button
                              key={cat}
                              type="button"
                              onClick={() => toggleAdditionalCategory(cat)}
                              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                                selected
                                  ? "border-[#FF5416]/60 bg-[#FF5416]/15 text-[#FFB396]"
                                  : "border-white/10 bg-[#0B0B0B] text-neutral-400 hover:border-white/25 hover:text-white"
                              }`}
                            >
                              {selected ? `✓ ${cat}` : `+ ${cat}`}
                            </button>
                          );
                        })}
                      </div>
                    )
                  );
                })()}

                <div className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newAdditionalCategory}
                    onChange={(e) => setNewAdditionalCategory(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomAdditionalCategory();
                      }
                    }}
                    placeholder="Add additional category (type new or existing name)..."
                    className="h-9 flex-1 rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAdditionalCategory}
                    className="h-9 shrink-0 rounded-xl border border-white/15 bg-[#1B1B1B] px-3.5 text-xs font-medium text-neutral-200 transition-colors hover:border-[#FF5416]/60 hover:text-white"
                  >
                    + Add Category
                  </button>
                </div>
              </div>

              {/* Orientation & Format */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="wp-orientation"
                    className="block text-xs font-medium text-neutral-300"
                  >
                    Orientation
                  </label>
                  <select
                    id="wp-orientation"
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                  >
                    <option value="AUTO">Auto-detect from image</option>
                    <option value="LANDSCAPE">LANDSCAPE (16:9 / 4:3)</option>
                    <option value="ULTRAWIDE">ULTRAWIDE (21:9)</option>
                    <option value="PORTRAIT">PORTRAIT (9:16)</option>
                    <option value="SQUARE">SQUARE (1:1)</option>
                  </select>
                </div>

                {(mode === "create" || file || mobileFile) && (
                  <div>
                    <label
                      htmlFor="wp-format"
                      className="block text-xs font-medium text-neutral-300"
                    >
                      Master Variant Format
                    </label>
                    <select
                      id="wp-format"
                      value={format}
                      onChange={(e) =>
                        setFormat(e.target.value === "png" ? "png" : "jpg")
                      }
                      className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                    >
                      <option value="jpg">JPEG (MozJPEG Quality 93)</option>
                      <option value="png">PNG (Lossless Compression)</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Tags */}
              <div>
                <label
                  htmlFor="wp-tags"
                  className="block text-xs font-medium text-neutral-300"
                >
                  Tags (comma-separated)
                </label>
                <input
                  id="wp-tags"
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="impasto, golden-hour, alpine, warm-ochre"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white placeholder:text-neutral-600 focus:border-[#FF5416] focus:outline-none"
                />
                {suggestedTags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {suggestedTags.slice(0, 14).map((t) => {
                      const active = tagsInput
                        .split(/[;|,]/)
                        .map((x) => x.trim().toLowerCase())
                        .includes(t.toLowerCase());
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => toggleSuggestedTag(t)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                            active
                              ? "border-[#FF5416] bg-[#FF5416]/20 text-[#FF885C]"
                              : "border-white/10 bg-[#0B0B0B] text-neutral-400 hover:text-white"
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Published & Mobile Only toggles */}
              <div className="space-y-2.5">
                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <input
                    type="checkbox"
                    checked={published}
                    onChange={(e) => setPublished(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 bg-[#0B0B0B] accent-[#FF5416]"
                  />
                  Published in public gallery &amp; member vault
                </label>

                <label className="flex items-center gap-2.5 text-xs text-neutral-300">
                  <input
                    type="checkbox"
                    checked={mobileOnly}
                    onChange={(e) => {
                      const next = e.target.checked;
                      setMobileOnly(next);
                      if (next && orientation === "AUTO") {
                        setOrientation("PORTRAIT");
                      }
                    }}
                    className="h-4 w-4 rounded border-white/20 bg-[#0B0B0B] accent-[#FF5416]"
                  />
                  <span>
                    Mobile Only{" "}
                    <span className="text-neutral-500">
                      (features in Mobile section &amp; generates Phone 4K 9:16 + Lock Screen sizes only)
                    </span>
                  </span>
                </label>
              </div>

              {error && (
                <p className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
                  {error}
                </p>
              )}
              </div>

              <div className="flex shrink-0 items-center justify-end gap-3 border-t border-white/10 bg-[#151515] px-5 pt-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setOpen(false)}
                  className="h-10 rounded-xl border border-white/15 px-4 text-xs text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF5416] px-5 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {loading
                    ? file || mobileFile
                      ? mobileOnly
                        ? "Processing 2 mobile variants..."
                        : "Processing variants..."
                      : "Saving..."
                    : mode === "create"
                    ? "Upload & Publish"
                    : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
