import type { Metadata } from "next";
import "@fontsource/plus-jakarta-sans/400.css";
import "@fontsource/plus-jakarta-sans/500.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import { ConsentAndTracker } from "@/components/ConsentAndTracker";
import "./globals.css";

export const metadata: Metadata = {
  title: "CitrusLabs — AI Oil-Painting Wallpapers for Every Screen",
  description:
    "Members-only high-resolution wallpaper archive of AI-generated art in an impasto oil-painting style. Crafted for 4K desktop, ultrawide, iPad, and phone.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0B0B0B] text-neutral-50 antialiased selection:bg-[#FF5416]/30 selection:text-white"
      >
        {children}
        <ConsentAndTracker />
      </body>
    </html>
  );
}
