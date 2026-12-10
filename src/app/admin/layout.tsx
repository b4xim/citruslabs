import type { Metadata, Viewport } from "next";
import { getAdminUiBasePath } from "@/lib/admin/gate";

export const dynamic = "force-dynamic";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0B",
};

export async function generateMetadata(): Promise<Metadata> {
  const uiBase = getAdminUiBasePath();
  return {
    title: "CitrusLabs Admin — Private Operations Console",
    description:
      "Private CitrusLabs operations, analytics, and library management.",
    manifest: `${uiBase}/manifest.webmanifest`,
    robots: {
      index: false,
      follow: false,
    },
    appleWebApp: {
      capable: true,
      title: "Citrus Admin",
      statusBarStyle: "black-translucent",
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: [
        { url: "/favicon.ico", sizes: "48x48" },
        { url: "/pwa/admin-icon-192.png", sizes: "192x192", type: "image/png" },
        { url: "/pwa/admin-icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      shortcut: "/favicon.ico",
      apple: [
        {
          url: "/pwa/admin-icon-180.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    other: {
      "apple-mobile-web-app-capable": "yes",
    },
  };
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
