import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "CitrusLabs Admin — Private Operations Console",
  description: "Private CitrusLabs operations, analytics, and library management.",
  robots: {
    index: false,
    follow: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/brand/logo-mark.png", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-icon.png",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
