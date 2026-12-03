import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getSiteMaintenanceState } from "@/lib/settings";
import { getStorageDriver } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [categoryCount, wallpaperCount, fileCount, maintenance] = await Promise.all([
      prisma.category.count(),
      prisma.wallpaper.count(),
      prisma.wallpaperFile.count(),
      getSiteMaintenanceState(),
    ]);

    const storage = getStorageDriver();

    return NextResponse.json({
      status: "ok",
      database: "connected",
      storageDriver: storage.driverName,
      maintenanceMode: maintenance.maintenanceMode,
      counts: {
        categories: categoryCount,
        wallpapers: wallpaperCount,
        wallpaperFiles: fileCount,
      },
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Healthcheck failed:", err);
    return NextResponse.json(
      {
        status: "degraded",
        database: "disconnected",
        error: err instanceof Error ? err.message : "Unknown error",
      },
      { status: 503 }
    );
  }
}
