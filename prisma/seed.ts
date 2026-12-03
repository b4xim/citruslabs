import {
  ColorFamily,
  DeviceType,
  MembershipTier,
  Orientation,
  PrismaClient,
  WallpaperTier,
} from "@prisma/client";
import sharp from "sharp";
import { createStorageDriverFromEnv } from "../src/lib/storage";
import {
  createWatermarkedPreview,
  createWatermarkedThumbnail,
} from "../src/lib/pipeline/watermark";

const prisma = new PrismaClient();

async function createPainterlyPlaceholderBuffer(
  dominantHex: string,
  orientation: Orientation
): Promise<Buffer> {
  const width = orientation === Orientation.PORTRAIT ? 800 : 1200;
  const height =
    orientation === Orientation.PORTRAIT
      ? 1200
      : orientation === Orientation.ULTRAWIDE
      ? 520
      : 800;

  const svg = `
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#111111" />
      <stop offset="55%" stop-color="${dominantHex}" />
      <stop offset="100%" stop-color="#0B0B0B" />
    </linearGradient>
    <radialGradient id="glow" cx="65%" cy="35%" r="55%">
      <stop offset="0%" stop-color="${dominantHex}" stop-opacity="0.85" />
      <stop offset="100%" stop-color="#0B0B0B" stop-opacity="0" />
    </radialGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#bg)" />
  <rect width="100%" height="100%" fill="url(#glow)" />
  <path d="M0 ${Math.round(height * 0.65)} Q ${Math.round(width * 0.35)} ${Math.round(height * 0.48)}, ${width} ${Math.round(height * 0.6)} L ${width} ${height} L 0 ${height} Z" fill="rgba(11,11,11,0.52)" />
  <path d="M0 ${Math.round(height * 0.78)} Q ${Math.round(width * 0.55)} ${Math.round(height * 0.66)}, ${width} ${Math.round(height * 0.76)} L ${width} ${height} L 0 ${height} Z" fill="rgba(11,11,11,0.72)" />
</svg>`.trim();

  return sharp(Buffer.from(svg, "utf8")).png().toBuffer();
}

const CATEGORIES = [
  {
    name: "Atmospheric Landscapes",
    slug: "atmospheric-landscapes",
    description: "Misty ridges, alpine twilight, and sweeping horizon studies in thick impasto brushwork.",
    sortOrder: 1,
  },
  {
    name: "Nocturnal Architecture",
    slug: "nocturnal-architecture",
    description: "Rain-slicked stone arches, lantern-lit courtyards, and shadowed quietude.",
    sortOrder: 2,
  },
  {
    name: "Coastal & Maritime",
    slug: "coastal-maritime",
    description: "Stormy headlands, amber lighthouse beams, and painterly seafoam.",
    sortOrder: 3,
  },
  {
    name: "Botanical Studies",
    slug: "botanical-studies",
    description: "Deep emerald canopies, wildflower meadows, and chiaroscuro conservatory studies.",
    sortOrder: 4,
  },
  {
    name: "Celestial & Abstracts",
    slug: "celestial-abstracts",
    description: "Gilded nebulae, textured mineral strata, and luminous nocturnal color fields.",
    sortOrder: 5,
  },
];

const TAGS = [
  { name: "Impasto", slug: "impasto" },
  { name: "Chiaroscuro", slug: "chiaroscuro" },
  { name: "Golden Hour", slug: "golden-hour" },
  { name: "Nocturne", slug: "nocturne" },
  { name: "Mist", slug: "mist" },
  { name: "Ocean", slug: "ocean" },
  { name: "Alpine", slug: "alpine" },
  { name: "Botanical", slug: "botanical" },
  { name: "Warm Ochre", slug: "warm-ochre" },
  { name: "Ultramarine", slug: "ultramarine" },
];

interface SeedWallpaper {
  title: string;
  slug: string;
  description: string;
  categorySlug: string;
  orientation: Orientation;
  dominantHex: string;
  colorFamily: ColorFamily;
  tierRequired: WallpaperTier;
  tagSlugs: string[];
}

const WALLPAPERS: SeedWallpaper[] = [
  // FREE sample pack (6 wallpapers)
  {
    title: "Amber Ridge at First Light",
    slug: "amber-ridge-at-first-light",
    description: "Warm ochre palette-knife strokes breaking through slate alpine mist.",
    categorySlug: "atmospheric-landscapes",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#C98A3A",
    colorFamily: ColorFamily.ORANGE,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["impasto", "golden-hour", "alpine", "warm-ochre"],
  },
  {
    title: "Ultramarine Tide Study",
    slug: "ultramarine-tide-study",
    description: "Deep Prussian blue swells layered with pale ivory crest highlights.",
    categorySlug: "coastal-maritime",
    orientation: Orientation.ULTRAWIDE,
    dominantHex: "#1E3A5F",
    colorFamily: ColorFamily.BLUE,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["impasto", "ocean", "ultramarine"],
  },
  {
    title: "Courtyard After Rain",
    slug: "courtyard-after-rain",
    description: "Muted lantern warmth reflected across wet cobblestone arches.",
    categorySlug: "nocturnal-architecture",
    orientation: Orientation.PORTRAIT,
    dominantHex: "#2B2D38",
    colorFamily: ColorFamily.BLACK,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["chiaroscuro", "nocturne"],
  },
  {
    title: "Fern Hollow in Viridian",
    slug: "fern-hollow-in-viridian",
    description: "Dense woodland undergrowth illuminated by a narrow shaft of morning sun.",
    categorySlug: "botanical-studies",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#2A4E3B",
    colorFamily: ColorFamily.GREEN,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["botanical", "mist", "chiaroscuro"],
  },
  {
    title: "Gilded Eclipse Horizon",
    slug: "gilded-eclipse-horizon",
    description: "Mineral charcoal textures accented with burnished gold-leaf brushstrokes.",
    categorySlug: "celestial-abstracts",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#D4AF37",
    colorFamily: ColorFamily.YELLOW,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["impasto", "warm-ochre", "nocturne"],
  },
  {
    title: "Winter Chalk Cliffs",
    slug: "winter-chalk-cliffs",
    description: "Soft alabaster fog drifting above pale limestone sea stacks.",
    categorySlug: "coastal-maritime",
    orientation: Orientation.PORTRAIT,
    dominantHex: "#D8D4CB",
    colorFamily: ColorFamily.WHITE,
    tierRequired: WallpaperTier.FREE,
    tagSlugs: ["mist", "ocean"],
  },

  // STARTER tier (4 additional wallpapers)
  {
    title: "Crimson Orchard Dusk",
    slug: "crimson-orchard-dusk",
    description: "Deep Venetian red foliage beneath a low indigo twilight sky.",
    categorySlug: "botanical-studies",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#7A2828",
    colorFamily: ColorFamily.RED,
    tierRequired: WallpaperTier.STARTER,
    tagSlugs: ["botanical", "chiaroscuro", "golden-hour"],
  },
  {
    title: "Obsidian Basilica Vault",
    slug: "obsidian-basilica-vault",
    description: "High vaulted stone ribs emerging from velvet darkness.",
    categorySlug: "nocturnal-architecture",
    orientation: Orientation.PORTRAIT,
    dominantHex: "#191B24",
    colorFamily: ColorFamily.BLACK,
    tierRequired: WallpaperTier.STARTER,
    tagSlugs: ["chiaroscuro", "nocturne"],
  },
  {
    title: "Sienna Valley Panorama",
    slug: "sienna-valley-panorama",
    description: "Rolling burnt-umber hills layered in warm late-afternoon haze.",
    categorySlug: "atmospheric-landscapes",
    orientation: Orientation.ULTRAWIDE,
    dominantHex: "#7B4F2C",
    colorFamily: ColorFamily.BROWN,
    tierRequired: WallpaperTier.STARTER,
    tagSlugs: ["impasto", "golden-hour", "warm-ochre"],
  },
  {
    title: "Amethyst Fog Over Fjord",
    slug: "amethyst-fog-over-fjord",
    description: "Violet-tinted dawn reflections across still northern waters.",
    categorySlug: "atmospheric-landscapes",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#55426E",
    colorFamily: ColorFamily.PURPLE,
    tierRequired: WallpaperTier.STARTER,
    tagSlugs: ["mist", "alpine", "nocturne"],
  },

  // PRO tier (4 exclusive wallpapers)
  {
    title: "Rose Quartz Breaking Wave",
    slug: "rose-quartz-breaking-wave",
    description: "Translucent blush dawn light caught inside curling ocean crests.",
    categorySlug: "coastal-maritime",
    orientation: Orientation.ULTRAWIDE,
    dominantHex: "#B87A86",
    colorFamily: ColorFamily.PINK,
    tierRequired: WallpaperTier.PRO,
    tagSlugs: ["impasto", "ocean", "golden-hour"],
  },
  {
    title: "Monolith in Pewter Mist",
    slug: "monolith-in-pewter-mist",
    description: "Weathered basalt crags sculpted with broad slate-grey palette strokes.",
    categorySlug: "atmospheric-landscapes",
    orientation: Orientation.PORTRAIT,
    dominantHex: "#6D727A",
    colorFamily: ColorFamily.GREY,
    tierRequired: WallpaperTier.PRO,
    tagSlugs: ["mist", "alpine", "impasto"],
  },
  {
    title: "Celestial Indigo Drift",
    slug: "celestial-indigo-drift",
    description: "Layered lapis lazuli oil glazes scattered with subtle ochre stardust.",
    categorySlug: "celestial-abstracts",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#203468",
    colorFamily: ColorFamily.BLUE,
    tierRequired: WallpaperTier.PRO,
    tagSlugs: ["ultramarine", "nocturne", "impasto"],
  },
  {
    title: "Nocturne Greenhouse Study",
    slug: "nocturne-greenhouse-study",
    description: "Glasshouse palms backlit by moonlight and warm amber sconces.",
    categorySlug: "botanical-studies",
    orientation: Orientation.LANDSCAPE,
    dominantHex: "#1E4435",
    colorFamily: ColorFamily.GREEN,
    tierRequired: WallpaperTier.PRO,
    tagSlugs: ["botanical", "chiaroscuro", "nocturne"],
  },
];

const DEVICE_VARIANTS: Array<{
  deviceType: DeviceType;
  width: number;
  height: number;
  format: string;
  approxBytes: number;
}> = [
  { deviceType: DeviceType.LAPTOP_16_9, width: 3840, height: 2160, format: "png", approxBytes: 6_400_000 },
  { deviceType: DeviceType.ULTRAWIDE_21_9, width: 3440, height: 1440, format: "png", approxBytes: 5_200_000 },
  { deviceType: DeviceType.PHONE_9_16, width: 2160, height: 3840, format: "png", approxBytes: 5_900_000 },
  { deviceType: DeviceType.IPAD, width: 2732, height: 2048, format: "png", approxBytes: 4_800_000 },
  { deviceType: DeviceType.LOCK_SCREEN, width: 1290, height: 2796, format: "png", approxBytes: 3_100_000 },
];

async function main() {
  console.log("Seeding categories...");
  const categoryMap = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
    categoryMap.set(cat.slug, record.id);
  }

  console.log("Seeding tags...");
  const tagMap = new Map<string, string>();
  for (const tag of TAGS) {
    const record = await prisma.tag.upsert({
      where: { slug: tag.slug },
      update: { name: tag.name },
      create: tag,
    });
    tagMap.set(tag.slug, record.id);
  }

  console.log("Seeding wallpapers and device file variants...");
  const storage = createStorageDriverFromEnv();

  for (const wp of WALLPAPERS) {
    const categoryId = categoryMap.get(wp.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing category for slug: ${wp.categorySlug}`);
    }

    const previewKey = `previews/${wp.slug}-preview.webp`;
    const thumbnailKey = `thumbnails/${wp.slug}-thumb.webp`;

    const hasPreview = await storage.exists("public", previewKey);
    const hasThumb = await storage.exists("public", thumbnailKey);
    if (!hasPreview || !hasThumb) {
      const baseBuffer = await createPainterlyPlaceholderBuffer(
        wp.dominantHex,
        wp.orientation
      );
      if (!hasPreview) {
        const previewBuf = await createWatermarkedPreview(baseBuffer);
        await storage.putObject({
          visibility: "public",
          key: previewKey,
          body: previewBuf,
          contentType: "image/webp",
        });
      }
      if (!hasThumb) {
        const thumbBuf = await createWatermarkedThumbnail(baseBuffer);
        await storage.putObject({
          visibility: "public",
          key: thumbnailKey,
          body: thumbBuf,
          contentType: "image/webp",
        });
      }
    }

    const wallpaper = await prisma.wallpaper.upsert({
      where: { slug: wp.slug },
      update: {
        title: wp.title,
        description: wp.description,
        categoryId,
        orientation: wp.orientation,
        dominantHex: wp.dominantHex,
        colorFamily: wp.colorFamily,
        tierRequired: wp.tierRequired,
        previewKey,
        thumbnailKey,
        published: true,
      },
      create: {
        title: wp.title,
        slug: wp.slug,
        description: wp.description,
        categoryId,
        orientation: wp.orientation,
        dominantHex: wp.dominantHex,
        colorFamily: wp.colorFamily,
        tierRequired: wp.tierRequired,
        previewKey,
        thumbnailKey,
        published: true,
      },
    });

    for (const tagSlug of wp.tagSlugs) {
      const tagId = tagMap.get(tagSlug);
      if (!tagId) continue;
      await prisma.wallpaperTag.upsert({
        where: {
          wallpaperId_tagId: { wallpaperId: wallpaper.id, tagId },
        },
        update: {},
        create: { wallpaperId: wallpaper.id, tagId },
      });
    }

    for (const variant of DEVICE_VARIANTS) {
      const storageKey = `wallpapers/${wp.slug}/${variant.deviceType.toLowerCase()}.${variant.format}`;
      await prisma.wallpaperFile.upsert({
        where: {
          wallpaperId_deviceType: {
            wallpaperId: wallpaper.id,
            deviceType: variant.deviceType,
          },
        },
        update: {
          width: variant.width,
          height: variant.height,
          format: variant.format,
          storageKey,
          sizeBytes: variant.approxBytes,
        },
        create: {
          wallpaperId: wallpaper.id,
          deviceType: variant.deviceType,
          width: variant.width,
          height: variant.height,
          format: variant.format,
          storageKey,
          sizeBytes: variant.approxBytes,
        },
      });
    }
  }

  console.log("Seeding tier prices (USD & INR)...");
  const TIER_PRICES = [
    { tier: MembershipTier.STARTER, currency: "USD", amount: 900, active: true },
    { tier: MembershipTier.PRO, currency: "USD", amount: 2400, active: true },
    { tier: MembershipTier.STARTER, currency: "INR", amount: 49900, active: true },
    { tier: MembershipTier.PRO, currency: "INR", amount: 149900, active: true },
  ];

  for (const tp of TIER_PRICES) {
    await prisma.tierPrice.upsert({
      where: {
        tier_currency: { tier: tp.tier, currency: tp.currency },
      },
      update: { amount: tp.amount, active: tp.active },
      create: tp,
    });
  }

  console.log("Seed complete: tier prices, 5 categories, 10 tags, 14 wallpapers, 70 device variants.");
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
