import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import { ConsentAndTracker } from "@/components/ConsentAndTracker";
import { MaintenanceScreen } from "@/components/MaintenanceScreen";
import { PromoOfferBanner } from "@/components/PromoOfferBanner";
import { PwaServiceWorkerRegister } from "@/components/PwaServiceWorkerRegister";
import { getAdminUiBasePath, isRequestOnAdminHost } from "@/lib/admin/gate";
import {
  DEFAULT_OG_IMAGE,
  DEFAULT_SEO_DESCRIPTION,
  DEFAULT_SEO_TITLE,
  SITE_KEYWORDS,
  SITE_NAME,
  getSiteUrl,
  toAbsoluteUrl,
} from "@/lib/seo";
import { getOfferSettings, getSiteMaintenanceState } from "@/lib/settings";
import "./globals.css";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B0B0B",
};

export async function generateMetadata(): Promise<Metadata> {
  let onAdminHost = false;
  try {
    const reqHeaders = await headers();
    const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
    onAdminHost = isRequestOnAdminHost(host, process.env.ADMIN_HOST);
  } catch {
    onAdminHost = false;
  }

  if (onAdminHost) {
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

  const siteUrl = getSiteUrl();
  const defaultOgImageUrl = toAbsoluteUrl(DEFAULT_OG_IMAGE);

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: DEFAULT_SEO_TITLE,
      template: `%s — ${SITE_NAME}`,
    },
    description: DEFAULT_SEO_DESCRIPTION,
    keywords: SITE_KEYWORDS,
    applicationName: SITE_NAME,
    authors: [{ name: SITE_NAME, url: siteUrl }],
    creator: SITE_NAME,
    publisher: SITE_NAME,
    category: "Digital Art",
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url: siteUrl,
      title: DEFAULT_SEO_TITLE,
      description: DEFAULT_SEO_DESCRIPTION,
      images: [
        {
          url: defaultOgImageUrl,
          alt: "CitrusLabs impasto oil-painting wallpaper collection",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: DEFAULT_SEO_TITLE,
      description: DEFAULT_SEO_DESCRIPTION,
      images: [defaultOgImageUrl],
    },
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
      "apple-mobile-web-app-capable": "yes",
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [maintenance, offer] = await Promise.all([
    getSiteMaintenanceState(),
    getOfferSettings(),
  ]);

  let onAdminHost = false;
  try {
    const reqHeaders = await headers();
    const host = reqHeaders.get("x-forwarded-host") ?? reqHeaders.get("host");
    onAdminHost = isRequestOnAdminHost(host, process.env.ADMIN_HOST);
  } catch {
    onAdminHost = false;
  }

  const showMaintenance = maintenance.maintenanceMode && !onAdminHost;
  const showPromoBanner =
    !showMaintenance && !onAdminHost && offer.offerEnabled && Boolean(offer.offerBannerText);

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
            {showPromoBanner && (
              <PromoOfferBanner
                badge={offer.offerBadge}
                text={offer.offerBannerText}
                dismissKey={offer.dismissKey}
              />
            )}
            {children}
            <ConsentAndTracker />
          </>
        )}
        <PwaServiceWorkerRegister />
      </body>
    </html>
  );
}
