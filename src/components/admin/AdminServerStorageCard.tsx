import { HardDrive } from "lucide-react";
import { formatStorageSize, type ServerDiskStats } from "@/lib/storage/disk";

export function AdminServerStorageCard({
  disk,
  className = "",
}: {
  disk: ServerDiskStats | null;
  className?: string;
}) {
  if (!disk) {
    return (
      <div
        className={`rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5 ${className}`}
      >
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-neutral-400">Server Disk Left</p>
          <HardDrive className="h-3.5 w-3.5 text-neutral-500" />
        </div>
        <p className="mt-2 text-sm font-semibold text-neutral-300">
          Unavailable
        </p>
        <p className="mt-1 text-[11px] text-neutral-500">
          Could not read filesystem stats
        </p>
      </div>
    );
  }

  const isLow = disk.usedPercent >= 85;
  const isCritical = disk.usedPercent >= 95;

  return (
    <div
      className={`rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-neutral-400">
          {disk.storageDriver === "s3"
            ? "VM Disk Left (S3 mode)"
            : "Server Disk Left"}
        </p>
        <HardDrive
          className={`h-3.5 w-3.5 ${
            isCritical
              ? "text-red-400"
              : isLow
              ? "text-[#FF5416]"
              : "text-neutral-500"
          }`}
        />
      </div>

      <p
        className={`mt-2 text-xl font-semibold sm:text-2xl ${
          isCritical
            ? "text-red-400"
            : isLow
            ? "text-[#FF7038]"
            : "text-emerald-400"
        }`}
      >
        {formatStorageSize(disk.freeBytes)} left
      </p>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${
            isCritical
              ? "bg-red-500"
              : isLow
              ? "bg-[#FF5416]"
              : "bg-emerald-500"
          }`}
          style={{ width: `${disk.usedPercent}%` }}
        />
      </div>

      <p className="mt-2 text-[11px] text-neutral-500">
        {formatStorageSize(disk.usedBytes)} / {formatStorageSize(disk.totalBytes)}{" "}
        used ({disk.usedPercent}%)
      </p>
    </div>
  );
}
