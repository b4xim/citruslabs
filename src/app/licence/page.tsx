import type { Metadata } from "next";
import { LegalPageShell } from "@/components/LegalPageShell";
import { buildPageMetadata } from "@/lib/seo";

export const metadata: Metadata = buildPageMetadata({
  title: "Personal-Use Wallpaper Licence",
  description:
    "Personal-use licensing rights and restrictions for all free, Starter, and Pro Vault digital wallpapers on CitrusLabs.",
  path: "/licence",
});

export default function LicencePage() {
  return (
    <LegalPageShell
      eyebrow="Usage Rights"
      title="Personal-Use Wallpaper Licence"
      lastUpdated="December 2026"
    >
      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          1. Permitted Personal Use
        </h2>
        <p>
          Every free sample, Starter, and Pro Vault download grants you a
          non-exclusive, non-transferable, personal-use licence to display the
          wallpapers on all devices you personally own (laptops, ultrawide
          monitors, tablets, and phones).
        </p>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          2. Strictly Prohibited Uses
        </h2>
        <ul className="list-disc space-y-1.5 pl-5 text-neutral-300">
          <li>
            No resale, sublicensing, or redistribution of any CitrusLabs files,
            whether free or paid, modified or unmodified.
          </li>
          <li>
            No uploading to stock image platforms, wallpaper apps, NFT/crypto
            marketplaces, or public file repositories.
          </li>
          <li>
            No commercial print-on-demand, merchandise, or bundling inside
            commercial templates or apps.
          </li>
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-white">
          3. Digital Edition &amp; Display Mastering
        </h2>
        <p>
          All artworks in CitrusLabs are digital editions crafted in a tactile
          oil-painting style and mastered for multi-device display resolutions.
        </p>
      </section>
    </LegalPageShell>
  );
}
