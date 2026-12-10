"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";

export function AdminLogoutButton({
  apiBasePath,
  uiBasePath,
}: {
  apiBasePath: string;
  uiBasePath: string;
}) {
  const router = useRouter();

  async function logout() {
    await fetch(`${apiBasePath}/auth/logout`, { method: "POST" });
    router.push(`${uiBasePath}/login`);
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={logout}
      className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1B1B1B] px-3.5 py-1.5 text-xs font-medium text-neutral-200 hover:border-[#FF5416] hover:text-white"
    >
      <LogOut className="h-3.5 w-3.5" />
      <span>Sign Out</span>
    </button>
  );
}
