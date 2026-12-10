import Link from "next/link";
import { AdminFilterForm } from "@/components/admin/AdminFilterForm";
import { AdminServerStorageCard } from "@/components/admin/AdminServerStorageCard";
import { AdminShell } from "@/components/admin/AdminShell";
import { AdminWallpaperFormButton } from "@/components/admin/AdminWallpaperFormModal";
import { DeleteWallpaperButton } from "@/components/admin/DeleteWallpaperButton";
import { PublishToggleButton } from "@/components/admin/PublishToggleButton";
import { requireVerifiedAdminPage } from "@/lib/admin/auth";
import { getAdminApiBasePath, getAdminUiBasePath } from "@/lib/admin/gate";
import { prisma } from "@/lib/db";
import { getServerDiskStats, getStorageDriver } from "@/lib/storage";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default async function AdminLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; tier?: string; mobile?: string; page?: string }>;
}) {
  const admin = await requireVerifiedAdminPage();
  const uiBase = getAdminUiBasePath();
  const apiBase = getAdminApiBasePath();
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const q = sp.q?.trim() ?? "";
  const tierFilter = sp.tier?.toUpperCase() || "";
  const mobileFilter = sp.mobile === "1";
  const storage = getStorageDriver();

  const [rows, totalCountRows, storageTotal, allCategories, allTags, diskStats] =
    await Promise.all([
      prisma.$queryRaw<
        Array<{
          wallpaper_id: string;
          title: string;
          slug: string;
          description: string | null;
          published: boolean;
          mobile_only: boolean;
          tier_required: "FREE" | "STARTER" | "PRO";
          orientation: "LANDSCAPE" | "ULTRAWIDE" | "PORTRAIT" | "SQUARE";
          color_family: string;
          thumbnail_key: string | null;
          mobile_thumbnail_key: string | null;
          category_name: string;
          additional_category_names: string[];
          tag_names: string[];
          storage_bytes: bigint;
          download_count: number;
        }>
      >`
        SELECT
          w."id" AS wallpaper_id,
          w."title",
          w."slug",
          w."description",
          w."published",
          w."mobile_only",
          w."tier_required"::text AS tier_required,
          w."orientation"::text AS orientation,
          w."color_family"::text AS color_family,
          w."thumbnail_key",
          w."mobile_thumbnail_key",
          c."name" AS category_name,
          COALESCE(c_agg."additional_category_names", ARRAY[]::text[]) AS additional_category_names,
          COALESCE(
            ARRAY_AGG(t."name" ORDER BY t."name") FILTER (WHERE t."name" IS NOT NULL),
            ARRAY[]::text[]
          ) AS tag_names,
          COALESCE(f_agg."storage_bytes", 0)::bigint AS storage_bytes,
          COALESCE(d_agg."download_count", 0)::int AS download_count
        FROM "wallpapers" w
        JOIN "categories" c ON c."id" = w."category_id"
        LEFT JOIN (
          SELECT wc."wallpaper_id",
            ARRAY_AGG(ec."name" ORDER BY ec."sort_order", ec."name") AS additional_category_names
          FROM "wallpaper_categories" wc
          JOIN "categories" ec ON ec."id" = wc."category_id"
          JOIN "wallpapers" w2 ON w2."id" = wc."wallpaper_id"
          WHERE wc."category_id" <> w2."category_id"
          GROUP BY wc."wallpaper_id"
        ) c_agg ON c_agg."wallpaper_id" = w."id"
        LEFT JOIN "wallpaper_tags" wt ON wt."wallpaper_id" = w."id"
        LEFT JOIN "tags" t ON t."id" = wt."tag_id"
        LEFT JOIN (
          SELECT "wallpaper_id", SUM("size_bytes")::bigint AS storage_bytes
          FROM "wallpaper_files"
          GROUP BY "wallpaper_id"
        ) f_agg ON f_agg."wallpaper_id" = w."id"
        LEFT JOIN (
          SELECT wf."wallpaper_id", COUNT(*)::int AS download_count
          FROM "downloads" d
          JOIN "wallpaper_files" wf ON wf."id" = d."file_id"
          GROUP BY wf."wallpaper_id"
        ) d_agg ON d_agg."wallpaper_id" = w."id"
        WHERE (${q} = '' OR w."title" ILIKE '%' || ${q} || '%' OR w."slug" ILIKE '%' || ${q} || '%')
          AND (${tierFilter} = '' OR w."tier_required"::text = ${tierFilter})
          AND (${mobileFilter} = false OR w."mobile_only" = true)
        GROUP BY w."id", c."name", c_agg."additional_category_names", f_agg."storage_bytes", d_agg."download_count"
        ORDER BY w."created_at" DESC
        LIMIT ${PAGE_SIZE} OFFSET ${(page - 1) * PAGE_SIZE}
      `,
      prisma.$queryRaw<Array<{ cnt: number }>>`
        SELECT COUNT(*)::int AS cnt
        FROM "wallpapers" w
        WHERE (${q} = '' OR w."title" ILIKE '%' || ${q} || '%' OR w."slug" ILIKE '%' || ${q} || '%')
          AND (${tierFilter} = '' OR w."tier_required"::text = ${tierFilter})
          AND (${mobileFilter} = false OR w."mobile_only" = true)
      `,
      prisma.wallpaperFile.aggregate({
        _sum: { sizeBytes: true },
        _count: { _all: true },
      }),
      prisma.category.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { name: true },
      }),
      prisma.tag.findMany({
        orderBy: { name: "asc" },
        select: { name: true },
      }),
      getServerDiskStats(),
    ]);

  const totalCount = totalCountRows[0]?.cnt ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const categoryNames = allCategories.map((c) => c.name);
  const tagNames = allTags.map((t) => t.name);

  function buildPageHref(nextPage: number): string {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (tierFilter) params.set("tier", tierFilter);
    if (mobileFilter) params.set("mobile", "1");
    params.set("page", String(nextPage));
    return `${uiBase}/library?${params.toString()}`;
  }

  return (
    <AdminShell
      adminEmail={admin.email}
      uiBasePath={uiBase}
      apiBasePath={apiBase}
      activeTab="library"
      title="Wallpaper Library"
      subtitle="Upload new artworks with metadata, edit details, publish/unpublish with audit logging, and inspect storage footprint."
    >
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Matching Artworks</p>
          <p className="mt-2 text-2xl font-semibold text-white">{totalCount}</p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Total Master Files</p>
          <p className="mt-2 text-2xl font-semibold text-white">
            {storageTotal._count._all}
          </p>
        </div>
        <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5">
          <p className="text-xs text-neutral-400">Total Storage Used</p>
          <p className="mt-2 text-2xl font-semibold text-[#FF7038]">
            {formatBytes(storageTotal._sum.sizeBytes ?? 0)}
          </p>
        </div>
        <AdminServerStorageCard disk={diskStats} />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-white/[0.08] bg-[#141414] p-4 lg:flex-row lg:items-center lg:justify-between">
        <AdminFilterForm
          action={`${uiBase}/library`}
          className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3"
        >
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Search title or slug..."
            className="col-span-2 h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
          />
          <select
            name="tier"
            defaultValue={tierFilter}
            className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
          >
            <option value="">All Tiers</option>
            <option value="FREE">Free Sample</option>
            <option value="STARTER">Starter</option>
            <option value="PRO">Pro</option>
          </select>
          <select
            name="mobile"
            defaultValue={mobileFilter ? "1" : ""}
            className="h-10 rounded-xl border border-white/10 bg-[#0B0B0B] px-3 text-xs text-white"
          >
            <option value="">All Editions</option>
            <option value="1">Mobile Only</option>
          </select>
          <button
            type="submit"
            className="col-span-2 h-10 rounded-xl border border-white/15 bg-[#1B1B1B] text-xs font-semibold text-white hover:border-white/30 sm:col-span-1"
          >
            Filter Library
          </button>
        </AdminFilterForm>

        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          <Link
            href={`${uiBase}/settings#homepage-images`}
            className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-white/15 bg-[#1B1B1B] px-4 text-xs font-semibold text-neutral-200 transition-colors hover:border-[#FF5416]/60 hover:text-white sm:flex-initial"
          >
            Homepage Images
          </Link>
          <AdminWallpaperFormButton
            mode="create"
            apiBasePath={apiBase}
            categories={categoryNames}
            suggestedTags={tagNames}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
        {/* Mobile card list */}
        <div className="space-y-3 md:hidden">
          {rows.map((r) => {
            const thumbUrl = r.thumbnail_key
              ? storage.getPublicUrl(r.thumbnail_key)
              : null;
            const mobileThumbUrl = r.mobile_thumbnail_key
              ? storage.getPublicUrl(r.mobile_thumbnail_key)
              : null;
            return (
              <div
                key={r.wallpaper_id}
                className="rounded-2xl border border-white/[0.08] bg-[#0B0B0B] p-3.5"
              >
                <div className="flex items-start gap-3">
                  <div className="h-14 w-20 shrink-0 overflow-hidden rounded-xl border border-white/10 bg-[#141414]">
                    {thumbUrl && (
                      <img
                        src={thumbUrl}
                        alt={r.title}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-white">
                        {r.title}
                      </p>
                      {r.mobile_only ? (
                        <span className="rounded-full border border-[#FF5416]/40 bg-[#FF5416]/15 px-2 py-0.5 text-[10px] font-medium text-[#FFB396]">
                          Mobile
                        </span>
                      ) : r.mobile_thumbnail_key ? (
                        <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-200">
                          Dual Mobile
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                      /{r.slug}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-400">
                      <span>
                        {[r.category_name, ...(r.additional_category_names ?? [])].join(", ")}
                      </span>
                      <span className="text-neutral-200">{r.tier_required}</span>
                      <span>{r.download_count} dl</span>
                      <span>{formatBytes(Number(r.storage_bytes))}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-3">
                  <PublishToggleButton
                    wallpaperId={r.wallpaper_id}
                    title={r.title}
                    published={r.published}
                    apiBasePath={apiBase}
                  />
                  <div className="flex items-center gap-2">
                    <AdminWallpaperFormButton
                      mode="edit"
                      apiBasePath={apiBase}
                      categories={categoryNames}
                      suggestedTags={tagNames}
                      initial={{
                        id: r.wallpaper_id,
                        title: r.title,
                        slug: r.slug,
                        description: r.description ?? "",
                        categoryName: r.category_name,
                        additionalCategories: r.additional_category_names ?? [],
                        tags: r.tag_names ?? [],
                        tierRequired: r.tier_required,
                        orientation: r.orientation,
                        published: r.published,
                        mobileOnly: r.mobile_only,
                        thumbnailUrl: thumbUrl,
                        mobileThumbnailUrl: mobileThumbUrl,
                      }}
                    />
                    <DeleteWallpaperButton
                      wallpaperId={r.wallpaper_id}
                      title={r.title}
                      apiBasePath={apiBase}
                    />
                  </div>
                </div>
              </div>
            );
          })}
          {rows.length === 0 && (
            <p className="py-8 text-center text-xs text-neutral-500">
              No wallpapers match this filter.
            </p>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-neutral-400">
              <tr>
                <th className="py-2.5 pr-4">Artwork</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4">Tier</th>
                <th className="py-2.5 pr-4 text-right">Downloads</th>
                <th className="py-2.5 pr-4 text-right">Storage</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {rows.map((r) => {
                const thumbUrl = r.thumbnail_key
                  ? storage.getPublicUrl(r.thumbnail_key)
                  : null;
                const mobileThumbUrl = r.mobile_thumbnail_key
                  ? storage.getPublicUrl(r.mobile_thumbnail_key)
                  : null;
                return (
                  <tr key={r.wallpaper_id} className="text-neutral-200">
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 bg-[#0B0B0B]">
                          {thumbUrl && (
                            <img
                              src={thumbUrl}
                              alt={r.title}
                              className="h-full w-full object-cover"
                            />
                          )}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-white">{r.title}</p>
                            {r.mobile_only ? (
                              <span className="rounded-full border border-[#FF5416]/40 bg-[#FF5416]/15 px-2 py-0.5 text-[10px] font-medium text-[#FFB396]">
                                Mobile
                              </span>
                            ) : r.mobile_thumbnail_key ? (
                              <span className="rounded-full border border-white/15 bg-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-200">
                                Dual Mobile
                              </span>
                            ) : null}
                          </div>
                          <p className="text-[11px] text-neutral-500">
                            /{r.slug}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 text-neutral-400">
                      <span>{r.category_name}</span>
                      {(r.additional_category_names?.length ?? 0) > 0 && (
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          +{r.additional_category_names.join(", ")}
                        </p>
                      )}
                    </td>
                    <td className="py-2.5 pr-4">{r.tier_required}</td>
                    <td className="py-2.5 pr-4 text-right">{r.download_count}</td>
                    <td className="py-2.5 pr-4 text-right text-neutral-400">
                      {formatBytes(Number(r.storage_bytes))}
                    </td>
                    <td className="py-2.5 pr-4">
                      <PublishToggleButton
                        wallpaperId={r.wallpaper_id}
                        title={r.title}
                        published={r.published}
                        apiBasePath={apiBase}
                      />
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <AdminWallpaperFormButton
                          mode="edit"
                          apiBasePath={apiBase}
                          categories={categoryNames}
                          suggestedTags={tagNames}
                          initial={{
                            id: r.wallpaper_id,
                            title: r.title,
                            slug: r.slug,
                            description: r.description ?? "",
                            categoryName: r.category_name,
                            additionalCategories: r.additional_category_names ?? [],
                            tags: r.tag_names ?? [],
                            tierRequired: r.tier_required,
                            orientation: r.orientation,
                            published: r.published,
                            mobileOnly: r.mobile_only,
                            thumbnailUrl: thumbUrl,
                            mobileThumbnailUrl: mobileThumbUrl,
                          }}
                        />
                        <DeleteWallpaperButton
                          wallpaperId={r.wallpaper_id}
                          title={r.title}
                          apiBasePath={apiBase}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex items-center justify-between text-xs text-neutral-400">
          <span>
            Page {page} of {totalPages}
          </span>
          <div className="flex gap-2">
            {page > 1 && (
              <Link
                href={buildPageHref(page - 1)}
                className="inline-flex min-h-[34px] items-center rounded-full border border-white/10 px-3.5 py-1 hover:text-white"
              >
                Previous
              </Link>
            )}
            {page < totalPages && (
              <Link
                href={buildPageHref(page + 1)}
                className="inline-flex min-h-[34px] items-center rounded-full border border-white/10 px-3.5 py-1 hover:text-white"
              >
                Next
              </Link>
            )}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
