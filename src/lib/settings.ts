import { NextResponse } from "next/server";
import { prisma } from "./db";

export interface MaintenanceState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  updatedBy: string | null;
  updatedAt: Date | null;
}

export const DEFAULT_MAINTENANCE_MESSAGE =
  "CitrusLabs is undergoing scheduled maintenance. Please check back shortly.";

export async function getSiteMaintenanceState(): Promise<MaintenanceState> {
  try {
    if (!prisma?.siteSettings) {
      return {
        maintenanceMode: false,
        maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: null,
        updatedAt: null,
      };
    }
    const row = await prisma.siteSettings.findUnique({
      where: { id: "default" },
    });
    if (!row) {
      return {
        maintenanceMode: false,
        maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
        updatedBy: null,
        updatedAt: null,
      };
    }
    return {
      maintenanceMode: row.maintenanceMode,
      maintenanceMessage:
        row.maintenanceMessage.trim() || DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: row.updatedBy,
      updatedAt: row.updatedAt,
    };
  } catch {
    return {
      maintenanceMode: false,
      maintenanceMessage: DEFAULT_MAINTENANCE_MESSAGE,
      updatedBy: null,
      updatedAt: null,
    };
  }
}

export async function maintenanceJsonResponseIfActive(): Promise<NextResponse | null> {
  const state = await getSiteMaintenanceState();
  if (!state.maintenanceMode) return null;
  return NextResponse.json(
    { error: state.maintenanceMessage, maintenanceMode: true },
    { status: 503 }
  );
}
