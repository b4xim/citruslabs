import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as salesExportGet } from "@/app/api/admin/sales/export/route";
import {
  aggregateRevenueByCurrency,
  computePercentDelta,
  resolvePeriodWindow,
} from "@/lib/admin/metrics";
import {
  computeDiskStatsFromStatfs,
  formatStorageSize,
  getServerDiskStats,
} from "@/lib/storage/disk";

describe("Admin revenue currency separation and period comparisons", () => {
  it("tracks USD and INR strictly separately without summing across currencies", () => {
    const totals = aggregateRevenueByCurrency([
      { currency: "USD", amount: 2400, count: 2 },
      { currency: "INR", amount: 149900, count: 3 },
      { currency: "usd", amount: 900, count: 1 },
      { currency: "INR", amount: 49900, count: 1 },
    ]);

    expect(totals).toEqual({
      usdMinor: 3300,
      usdOrders: 3,
      inrMinor: 199800,
      inrOrders: 4,
    });
    expect(totals.usdMinor + totals.inrMinor).not.toBe(totals.usdMinor);
  });

  it("computes previous comparison windows and percentage deltas accurately", () => {
    const now = new Date("2026-12-15T12:00:00Z");
    const win7d = resolvePeriodWindow("7d", now);
    expect(win7d.currentStart?.toISOString()).toBe("2026-12-08T12:00:00.000Z");
    expect(win7d.previousStart?.toISOString()).toBe("2026-12-01T12:00:00.000Z");
    expect(win7d.previousEnd?.toISOString()).toBe("2026-12-08T12:00:00.000Z");

    expect(computePercentDelta(15, 10)).toBe(50);
    expect(computePercentDelta(5, 10)).toBe(-50);
    expect(computePercentDelta(5, 0)).toBeNull();
  });

  it("returns 404 on /api/admin/sales/export for non-admin hosts or unauthenticated callers", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const req = new NextRequest("https://citruslabs.com/api/admin/sales/export", {
      headers: { host: "citruslabs.com" },
    });
    const res = await salesExportGet(req);
    expect(res.status).toBe(404);
  });

  it("computes server disk stats and formats storage sizes accurately", async () => {
    const parsed = computeDiskStatsFromStatfs({
      bsize: 4096,
      blocks: 50_000_000,
      bfree: 43_500_000,
      bavail: 42_000_000,
      storageDriver: "local",
      targetPath: "/app/.storage",
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.totalBytes).toBe(4096 * 50_000_000);
    expect(parsed?.freeBytes).toBe(4096 * 42_000_000);
    expect(parsed?.usedBytes).toBe(4096 * 6_500_000);
    expect(parsed?.usedPercent).toBe(13);
    expect(formatStorageSize(1024 * 1024 * 1024 * 160.25)).toBe("160.3 GB");

    expect(
      computeDiskStatsFromStatfs({
        bsize: 0,
        blocks: 100,
        bfree: 50,
        bavail: 50,
        storageDriver: "local",
        targetPath: "/app/.storage",
      })
    ).toBeNull();

    const liveLocal = await getServerDiskStats({
      NODE_ENV: "test",
      STORAGE_DRIVER: "local",
      LOCAL_STORAGE_ROOT: process.cwd(),
    });
    expect(liveLocal).not.toBeNull();
    expect(liveLocal!.freeBytes).toBeGreaterThan(0);
    expect(liveLocal!.totalBytes).toBeGreaterThanOrEqual(liveLocal!.freeBytes);
  });
});
