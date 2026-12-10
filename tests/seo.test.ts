import { describe, expect, it, vi } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { prisma } from "@/lib/db";
import {
  DEFAULT_OG_IMAGE,
  buildPageMetadata,
  getSiteUrl,
  serializeJsonLd,
  toAbsoluteUrl,
} from "@/lib/seo";

describe("SEO utilities, robots, and sitemap", () => {
  it("normalizes APP_URL and builds absolute URLs safely", () => {
    const prev = process.env.APP_URL;
    try {
      process.env.APP_URL = "https://citruslabs.co///";
      expect(getSiteUrl()).toBe("https://citruslabs.co");
      expect(toAbsoluteUrl("/gallery/amber-ridge")).toBe(
        "https://citruslabs.co/gallery/amber-ridge"
      );
      expect(toAbsoluteUrl("https://cdn.example.com/art.webp")).toBe(
        "https://cdn.example.com/art.webp"
      );

      process.env.APP_URL = "not-a-valid-url";
      expect(getSiteUrl()).toBe("https://citruslabs.co");
    } finally {
      process.env.APP_URL = prev;
    }
  });

  it("escapes unsafe script characters when serializing JSON-LD", () => {
    const serialized = serializeJsonLd({
      name: "Ocean <script>alert('xss')</script> & Wave",
    });
    expect(serialized).not.toContain("<");
    expect(serialized).not.toContain(">");
    expect(serialized).toContain("\\u003cscript\\u003e");
    expect(serialized).toContain("\\u0026");
  });

  it("builds consistent canonical, OpenGraph, Twitter, and robots metadata", () => {
    const prev = process.env.APP_URL;
    process.env.APP_URL = "https://citruslabs.co";
    try {
      const publicMeta = buildPageMetadata({
        title: "Coastal Oil-Painting Wallpapers",
        description: "Coastal artworks in 4K.",
        path: "/gallery/category/coastal",
        image: "/api/media/preview.webp",
      });
      expect(publicMeta.alternates?.canonical).toBe("/gallery/category/coastal");
      expect(publicMeta.openGraph?.url).toBe(
        "https://citruslabs.co/gallery/category/coastal"
      );
      expect(publicMeta.openGraph?.images).toEqual([
        {
          url: "https://citruslabs.co/api/media/preview.webp",
          alt: "Coastal Oil-Painting Wallpapers — CitrusLabs",
        },
      ]);
      expect(publicMeta.twitter).toMatchObject({
        card: "summary_large_image",
        images: ["https://citruslabs.co/api/media/preview.webp"],
      });

      const filteredMeta = buildPageMetadata({
        title: "Oil-Painting Wallpaper Gallery",
        description: "Filtered gallery.",
        path: "/gallery",
        robotsMode: "noindex-follow",
      });
      expect(filteredMeta.robots).toEqual({ index: false, follow: true });
      expect(filteredMeta.openGraph?.images).toEqual([
        {
          url: `https://citruslabs.co${DEFAULT_OG_IMAGE}`,
          alt: "Oil-Painting Wallpaper Gallery — CitrusLabs",
        },
      ]);

      const privateMeta = buildPageMetadata({
        title: "Member Vault",
        description: "Vault.",
        path: "/vault",
        robotsMode: "noindex-nofollow",
      });
      expect(privateMeta.robots).toEqual({ index: false, follow: false });
    } finally {
      process.env.APP_URL = prev;
    }
  });

  it("allows public media previews and disallows private paths in robots.txt", () => {
    const prev = process.env.APP_URL;
    process.env.APP_URL = "https://citruslabs.co";
    try {
      const result = robots();
      const rule = Array.isArray(result.rules) ? result.rules[0] : result.rules;
      expect(rule.allow).toContain("/api/media/");
      expect(rule.disallow).toEqual(
        expect.arrayContaining([
          "/admin",
          "/api/",
          "/vault",
          "/account",
          "/checkout/success",
          "/login",
        ])
      );
      expect(result.sitemap).toBe("https://citruslabs.co/sitemap.xml");
    } finally {
      process.env.APP_URL = prev;
    }
  });

  it("includes static routes, populated categories, and wallpapers with image URLs in sitemap.xml", async () => {
    const prevAppUrl = process.env.APP_URL;
    const prevDriver = process.env.STORAGE_DRIVER;
    process.env.APP_URL = "https://citruslabs.co";
    process.env.STORAGE_DRIVER = "local";

    const catSpy = vi
      .spyOn(prisma.category, "findMany")
      .mockResolvedValue([
        { slug: "coastal-maritime", createdAt: new Date("2026-12-01T00:00:00Z") },
      ] as never);
    const wpSpy = vi
      .spyOn(prisma.wallpaper, "findMany")
      .mockResolvedValue([
        {
          slug: "amber-ridge",
          updatedAt: new Date("2026-12-05T00:00:00Z"),
          previewKey: "previews/amber-ridge.webp",
          mobilePreviewKey: "previews/amber-ridge-mobile.webp",
        },
      ] as never);

    try {
      const entries = await sitemap();
      const urls = entries.map((e) => e.url);
      expect(urls).toContain("https://citruslabs.co");
      expect(urls).toContain("https://citruslabs.co/gallery");
      expect(urls).toContain("https://citruslabs.co/mobile");
      expect(urls).toContain("https://citruslabs.co/gallery/category/coastal-maritime");
      expect(urls).toContain("https://citruslabs.co/gallery/amber-ridge");

      const wpEntry = entries.find(
        (e) => e.url === "https://citruslabs.co/gallery/amber-ridge"
      );
      expect(wpEntry?.images).toEqual([
        "https://citruslabs.co/api/media/previews/amber-ridge.webp",
        "https://citruslabs.co/api/media/previews/amber-ridge-mobile.webp",
      ]);
    } finally {
      catSpy.mockRestore();
      wpSpy.mockRestore();
      process.env.APP_URL = prevAppUrl;
      process.env.STORAGE_DRIVER = prevDriver;
    }
  });
});
