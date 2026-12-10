"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Wrench,
} from "lucide-react";
import {
  AdminHomepageSettingsCard,
  HomepageCategoryOption,
  HomepageWallpaperOption,
} from "./AdminHomepageSettingsCard";
import { AdminOfferSettingsCard } from "./AdminOfferSettingsCard";
import type { TierPriceTable } from "@/lib/payments/pricing";
import type { OfferSettings } from "@/lib/settings";

export interface AdminUserSummary {
  id: string;
  email: string;
  username: string | null;
  role: "SUPERADMIN" | "ADMIN";
  isActive: boolean;
  totpEnabled: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

interface AdminSettingsClientProps {
  apiBasePath: string;
  offerSettings: OfferSettings;
  actualPrices: TierPriceTable;
  homepageSettings: {
    heroImageUrl: string | null;
    defaultHeroUrl: string;
    showcaseWallpaperIds: string[];
    homepageCategorySlugs: string[];
  };
  categories: HomepageCategoryOption[];
  publishedWallpapers: HomepageWallpaperOption[];
  currentAdmin: {
    id: string;
    email: string;
    username: string | null;
    role: "SUPERADMIN" | "ADMIN";
  };
  initialMaintenance: {
    maintenanceMode: boolean;
    maintenanceMessage: string;
    updatedBy: string | null;
  } | null;
  adminUsers: AdminUserSummary[] | null;
}

export function AdminSettingsClient({
  apiBasePath,
  offerSettings,
  actualPrices,
  homepageSettings,
  categories,
  publishedWallpapers,
  currentAdmin,
  initialMaintenance,
  adminUsers,
}: AdminSettingsClientProps) {
  const router = useRouter();
  const isSuperAdmin = currentAdmin.role === "SUPERADMIN";

  // Change password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwLoading, setPwLoading] = useState(false);
  const [pwStatus, setPwStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Maintenance state
  const [maintenanceMode, setMaintenanceMode] = useState(
    initialMaintenance?.maintenanceMode ?? false
  );
  const [maintenanceMessage, setMaintenanceMessage] = useState(
    initialMaintenance?.maintenanceMessage ??
      "CitrusLabs is undergoing scheduled maintenance. Please check back shortly."
  );
  const [maintLoading, setMaintLoading] = useState(false);
  const [maintStatus, setMaintStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Add admin user state
  const [newEmail, setNewEmail] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("");
  const [newRole, setNewRole] = useState<"ADMIN" | "SUPERADMIN">("ADMIN");
  const [createLoading, setCreateLoading] = useState(false);
  const [createStatus, setCreateStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);

  // Per-row admin management state
  const [rowBusyId, setRowBusyId] = useState<string | null>(null);
  const [rowStatus, setRowStatus] = useState<{
    type: "ok" | "error";
    text: string;
  } | null>(null);
  const [resetPasswordUser, setResetPasswordUser] = useState<{
    id: string;
    email: string;
  } | null>(null);
  const [resetPasswordValue, setResetPasswordValue] = useState("");

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwStatus(null);
    if (newPassword !== confirmPassword) {
      setPwStatus({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwStatus({
          type: "error",
          text: data.error ?? "Failed to update password.",
        });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwStatus({
        type: "ok",
        text: "Password updated cleanly. Other active sessions were signed out.",
      });
    } catch {
      setPwStatus({ type: "error", text: "Network error." });
    } finally {
      setPwLoading(false);
    }
  }

  async function handleSaveMaintenance(e: React.FormEvent) {
    e.preventDefault();
    setMaintStatus(null);
    setMaintLoading(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/maintenance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ maintenanceMode, maintenanceMessage }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMaintStatus({
          type: "error",
          text: data.error ?? "Failed to save maintenance settings.",
        });
        return;
      }
      setMaintStatus({
        type: "ok",
        text: data.maintenanceMode
          ? "Maintenance mode is now ACTIVE on the public storefront."
          : "Maintenance mode disabled. Public storefront is live.",
      });
      router.refresh();
    } catch {
      setMaintStatus({ type: "error", text: "Network error." });
    } finally {
      setMaintLoading(false);
    }
  }

  async function handleCreateAdminUser(e: React.FormEvent) {
    e.preventDefault();
    setCreateStatus(null);
    setCreateLoading(true);
    try {
      const res = await fetch(`${apiBasePath}/settings/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newEmail,
          username: newUsername,
          password: newUserPassword,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCreateStatus({
          type: "error",
          text: data.error ?? "Could not create admin user.",
        });
        return;
      }
      setNewEmail("");
      setNewUsername("");
      setNewUserPassword("");
      setNewRole("ADMIN");
      setCreateStatus({
        type: "ok",
        text: `Created ${data.adminUser.role} account (${data.adminUser.username} / ${data.adminUser.email}). They will enroll TOTP on first login.`,
      });
      router.refresh();
    } catch {
      setCreateStatus({ type: "error", text: "Network error." });
    } finally {
      setCreateLoading(false);
    }
  }

  async function runUserAction(
    userId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) {
    setRowStatus(null);
    setRowBusyId(userId);
    try {
      const res = await fetch(`${apiBasePath}/settings/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setRowStatus({
          type: "error",
          text: data.error ?? "Action failed.",
        });
        return;
      }
      setRowStatus({ type: "ok", text: successMsg });
      setResetPasswordUser(null);
      setResetPasswordValue("");
      router.refresh();
    } catch {
      setRowStatus({ type: "error", text: "Network error." });
    } finally {
      setRowBusyId(null);
    }
  }

  return (
    <div className="space-y-8">
      <AdminOfferSettingsCard
        apiBasePath={apiBasePath}
        initialOffer={offerSettings}
        actualPrices={actualPrices}
      />

      <AdminHomepageSettingsCard
        apiBasePath={apiBasePath}
        initialHeroUrl={homepageSettings.heroImageUrl}
        defaultHeroUrl={homepageSettings.defaultHeroUrl}
        initialShowcaseIds={homepageSettings.showcaseWallpaperIds}
        initialCategorySlugs={homepageSettings.homepageCategorySlugs}
        categories={categories}
        publishedWallpapers={publishedWallpapers}
      />

      {/* Top Grid: Account Password & Maintenance Mode */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* Change Own Password */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#1B1B1B] text-[#FF7038]">
                <KeyRound className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Account &amp; Password
                </h2>
                <p className="text-xs text-neutral-400">
                  Signed in as{" "}
                  <span className="text-neutral-200">{currentAdmin.email}</span>
                  {currentAdmin.username ? ` (${currentAdmin.username})` : ""}
                </p>
              </div>
            </div>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                isSuperAdmin
                  ? "border-[#FF5416]/40 bg-[#FF5416]/15 text-[#FF885C]"
                  : "border-white/15 bg-[#1B1B1B] text-neutral-300"
              }`}
            >
              {currentAdmin.role}
            </span>
          </div>

          <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-neutral-300">
                Current Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  New Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>
            </div>

            {pwStatus && (
              <p
                className={`rounded-xl border p-3 text-xs ${
                  pwStatus.type === "ok"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/30 bg-red-500/10 text-red-300"
                }`}
              >
                {pwStatus.text}
              </p>
            )}

            <button
              type="submit"
              disabled={pwLoading}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-60"
            >
              {pwLoading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Update My Password
            </button>
          </form>
        </section>

        {/* Maintenance Mode (Superadmin Only) */}
        {isSuperAdmin ? (
          <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#1B1B1B] text-[#FF7038]">
                  <Wrench className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Maintenance Mode
                  </h2>
                  <p className="text-xs text-neutral-400">
                    Temporarily pause public storefront &amp; downloads while
                    keeping Admin Console &amp; webhooks online.
                  </p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                  maintenanceMode
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                }`}
              >
                {maintenanceMode ? "MAINTENANCE ON" : "STOREFRONT LIVE"}
              </span>
            </div>

            <form onSubmit={handleSaveMaintenance} className="mt-5 space-y-4">
              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#0B0B0B] p-4">
                <div>
                  <p className="text-xs font-medium text-white">
                    Enable Public Maintenance Screen
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-400">
                    Public visitors see the maintenance notice; payment webhooks
                    and `/api/health` continue running.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={maintenanceMode}
                  onChange={(e) => setMaintenanceMode(e.target.checked)}
                  className="h-5 w-5 accent-[#FF5416]"
                />
              </label>

              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  Public Maintenance Message
                </label>
                <textarea
                  rows={3}
                  value={maintenanceMessage}
                  onChange={(e) => setMaintenanceMessage(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-white/15 bg-[#0B0B0B] p-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>

              {maintStatus && (
                <p
                  className={`rounded-xl border p-3 text-xs ${
                    maintStatus.type === "ok"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-red-500/30 bg-red-500/10 text-red-300"
                  }`}
                >
                  {maintStatus.text}
                </p>
              )}

              <button
                type="submit"
                disabled={maintLoading}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-60"
              >
                {maintLoading && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                )}
                Save Maintenance Settings
              </button>
            </form>
          </section>
        ) : (
          <section className="flex flex-col justify-center rounded-2xl border border-white/[0.08] bg-[#141414] p-6">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-neutral-400" />
              <div>
                <h2 className="text-base font-semibold text-white">
                  Superadmin Controls Restricted
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                  Your account has the <strong className="text-neutral-200">ADMIN</strong>{" "}
                  role. Maintenance Mode and Admin User Management are restricted
                  exclusively to <strong className="text-[#FF7038]">SUPERADMIN</strong>{" "}
                  accounts.
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* Superadmin Only: Add Admin User + Admin Directory */}
      {isSuperAdmin && adminUsers && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
            <div className="flex items-center gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-[#1B1B1B] text-[#FF7038]">
                <UserPlus className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-white">
                  Add New Admin User
                </h2>
                <p className="text-xs text-neutral-400">
                  Superadmin-only. New admins sign in with User ID + password and
                  enroll mandatory TOTP 2FA on first login.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleCreateAdminUser}
              className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
            >
              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  Admin Email *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="ops@citruslabs.co"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  User ID (Username) *
                </label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="alex"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  Initial Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newUserPassword}
                  onChange={(e) => setNewUserPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-neutral-300">
                  Role
                </label>
                <select
                  value={newRole}
                  onChange={(e) =>
                    setNewRole(
                      e.target.value === "SUPERADMIN" ? "SUPERADMIN" : "ADMIN"
                    )
                  }
                  className="mt-1.5 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
                >
                  <option value="ADMIN">ADMIN (Operations)</option>
                  <option value="SUPERADMIN">SUPERADMIN (Full Settings)</option>
                </select>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  disabled={createLoading}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#FF5416] px-4 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-60"
                >
                  {createLoading && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Create Admin
                </button>
              </div>
            </form>

            {createStatus && (
              <p
                className={`mt-4 rounded-xl border p-3 text-xs ${
                  createStatus.type === "ok"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    : "border-red-500/30 bg-red-500/10 text-red-300"
                }`}
              >
                {createStatus.text}
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#141414] p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-[#FF7038]" />
                <h2 className="text-base font-semibold text-white">
                  Administrator Accounts ({adminUsers.length})
                </h2>
              </div>
              {rowStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 text-xs ${
                    rowStatus.type === "ok"
                      ? "text-emerald-300"
                      : "text-red-300"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {rowStatus.text}
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-neutral-400">
                  <tr>
                    <th className="py-2.5 pr-4">Admin User</th>
                    <th className="py-2.5 pr-4">Role</th>
                    <th className="py-2.5 pr-4">2FA</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Last Login</th>
                    <th className="py-2.5">Superadmin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {adminUsers.map((u) => {
                    const isSelf = u.id === currentAdmin.id;
                    const busy = rowBusyId === u.id;
                    return (
                      <tr key={u.id} className="text-neutral-200">
                        <td className="py-3 pr-4">
                          <p className="font-medium text-white">
                            {u.email}
                            {isSelf && (
                              <span className="ml-2 text-[10px] text-[#FF7038]">
                                (you)
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            User ID: {u.username ?? "bootstrap env"}
                          </p>
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                              u.role === "SUPERADMIN"
                                ? "border-[#FF5416]/40 bg-[#FF5416]/15 text-[#FF885C]"
                                : "border-white/15 bg-[#1B1B1B] text-neutral-300"
                            }`}
                          >
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-neutral-300">
                          {u.totpEnabled ? "Enrolled" : "Pending Setup"}
                        </td>
                        <td className="py-3 pr-4">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
                              u.isActive
                                ? "bg-emerald-500/15 text-emerald-300"
                                : "bg-red-500/15 text-red-300"
                            }`}
                          >
                            {u.isActive ? "Active" : "Disabled"}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-neutral-400">
                          {u.lastLoginAt
                            ? u.lastLoginAt.slice(0, 16).replace("T", " ")
                            : "Never"}
                        </td>
                        <td className="py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {!isSelf && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runUserAction(
                                      u.id,
                                      {
                                        action: "set_role",
                                        role:
                                          u.role === "SUPERADMIN"
                                            ? "ADMIN"
                                            : "SUPERADMIN",
                                      },
                                      `Updated role for ${u.email}.`
                                    )
                                  }
                                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] hover:border-white/30"
                                >
                                  Make{" "}
                                  {u.role === "SUPERADMIN"
                                    ? "ADMIN"
                                    : "SUPERADMIN"}
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    runUserAction(
                                      u.id,
                                      {
                                        action: "toggle_active",
                                        isActive: !u.isActive,
                                      },
                                      `${
                                        u.isActive ? "Disabled" : "Enabled"
                                      } ${u.email}.`
                                    )
                                  }
                                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] hover:border-white/30"
                                >
                                  {u.isActive ? "Disable" : "Enable"}
                                </button>
                              </>
                            )}

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setResetPasswordUser({
                                  id: u.id,
                                  email: u.email,
                                });
                                setResetPasswordValue("");
                              }}
                              className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] hover:border-white/30"
                            >
                              Reset Password
                            </button>

                            {u.totpEnabled && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runUserAction(
                                    u.id,
                                    { action: "reset_totp" },
                                    `Reset 2FA for ${u.email}. They will re-enroll TOTP on next login.`
                                  )
                                }
                                className="rounded-lg border border-amber-500/30 px-2.5 py-1 text-[11px] text-amber-300 hover:border-amber-400"
                              >
                                Reset 2FA
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Inline Password Reset Dialog */}
      {resetPasswordUser && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl border border-white/15 bg-[#151515] px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-2xl sm:p-6">
            <h3 className="text-base font-semibold text-white">
              Reset Admin Password
            </h3>
            <p className="mt-1 text-xs text-neutral-400">
              Set a new password for{" "}
              <span className="text-neutral-200">
                {resetPasswordUser.email}
              </span>
              . Active sessions for this account will be signed out.
            </p>
            <input
              type="password"
              minLength={8}
              value={resetPasswordValue}
              onChange={(e) => setResetPasswordValue(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="mt-4 h-10 w-full rounded-xl border border-white/15 bg-[#0B0B0B] px-3 text-xs text-white focus:border-[#FF5416] focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetPasswordUser(null)}
                className="rounded-xl border border-white/15 px-3.5 py-2 text-xs text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  resetPasswordValue.length < 8 ||
                  rowBusyId === resetPasswordUser.id
                }
                onClick={() =>
                  runUserAction(
                    resetPasswordUser.id,
                    {
                      action: "reset_password",
                      newPassword: resetPasswordValue,
                    },
                    `Password reset for ${resetPasswordUser.email}.`
                  )
                }
                className="rounded-xl bg-[#FF5416] px-4 py-2 text-xs font-semibold text-white hover:bg-[#FF672F] disabled:opacity-50"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
