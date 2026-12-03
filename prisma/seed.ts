import { MembershipTier, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CATEGORIES = [
  {
    name: "Atmospheric Landscapes",
    slug: "atmospheric-landscapes",
    description:
      "Misty ridges, alpine twilight, and sweeping horizon studies in thick impasto brushwork.",
    sortOrder: 1,
  },
  {
    name: "Nocturnal Architecture",
    slug: "nocturnal-architecture",
    description:
      "Rain-slicked stone arches, lantern-lit courtyards, and shadowed quietude.",
    sortOrder: 2,
  },
  {
    name: "Coastal & Maritime",
    slug: "coastal-maritime",
    description:
      "Stormy headlands, amber lighthouse beams, and painterly seafoam.",
    sortOrder: 3,
  },
  {
    name: "Botanical Studies",
    slug: "botanical-studies",
    description:
      "Deep emerald canopies, wildflower meadows, and chiaroscuro conservatory studies.",
    sortOrder: 4,
  },
  {
    name: "Celestial & Abstracts",
    slug: "celestial-abstracts",
    description:
      "Gilded nebulae, textured mineral strata, and luminous nocturnal color fields.",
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

const TIER_PRICES = [
  { tier: MembershipTier.STARTER, currency: "USD", amount: 900, active: true },
  { tier: MembershipTier.PRO, currency: "USD", amount: 2400, active: true },
  { tier: MembershipTier.STARTER, currency: "INR", amount: 49900, active: true },
  { tier: MembershipTier.PRO, currency: "INR", amount: 149900, active: true },
];

async function main() {
  console.log("Seeding categories...");
  for (const cat of CATEGORIES) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {
        name: cat.name,
        description: cat.description,
        sortOrder: cat.sortOrder,
      },
      create: cat,
    });
  }

  console.log("Seeding tags...");
  for (const tag of TAGS) {
    await prisma.tag.upsert({
      where: { slug: tag.slug },
      update: { name: tag.name },
      create: tag,
    });
  }

  console.log("Seeding tier prices (USD & INR)...");
  for (const tp of TIER_PRICES) {
    await prisma.tierPrice.upsert({
      where: {
        tier_currency: { tier: tp.tier, currency: tp.currency },
      },
      update: { amount: tp.amount, active: tp.active },
      create: tp,
    });
  }

  console.log("Ensuring default site settings...");
  await prisma.siteSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default", maintenanceMode: false },
  });

  console.log(
    "Production seed complete: 5 categories, 10 tags, 4 tier prices (USD & INR), default site settings."
  );
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
