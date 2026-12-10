import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import { ConsentAndTracker } from "@/components/ConsentAndTracker";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { PwaServiceWorkerRegister } from "@/components/PwaServiceWorkerRegister";
import { isRequestOnAdminHost } from "@/lib/admin/gate";
import { getSiteMaintenanceState } from "@/lib/settings";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0B",
};

export const metadata: Metadata = {
  title: "CitrusLabs — Oil-Painting Wallpapers for Every Screen",
  description:
    "Members-only high-resolution wallpaper archive in an impasto oil-painting style. Crafted for 4K desktop, ultrawide, iPad, and phone.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "CitrusLabs",
    statusBarStyle: "black-translucent",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/pwa/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/pwa/icon-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const maintenance = await getSiteMaintenanceState();
  let showMaintenance = false;

  if (maintenance.maintenanceMode) {
    const reqHeaders = await headers();
    const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
    showMaintenance = !isRequestOnAdminHost(host, process.env.ADMIN_HOST);
  }

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0B0B0B] text-neutral-50 antialiased selection:bg-[#FF5416]/30 selection:text-white"
      >
        {showMaintenance ? (
          <MaintenanceScreen message={maintenance.maintenanceMessage} />
        ) : (
          <>
            {children}
            <ConsentAndTracker />
          </>
        )}
        <PwaServiceWorkerRegister />
      </body>
    </html>
  );
}
