import Link from "next/link";
import { getCurrentUser } from "@/lib/auth/session";
import { PillButton } from "./PillButton";

interface NavbarProps {
  embedded?: boolean;
}

export async function Navbar({ embedded = false }: NavbarProps) {
  const user = await getCurrentUser();

  return (
    <header
      className={
        embedded
          ? "flex items-center justify-between gap-4"
          : "mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-6 lg:max-w-[1800px] lg:px-12 xl:px-16"
      }
    >
      <Link
        href="/"
        aria-label="CitrusLabs home"
        className="inline-flex items-center transition-opacity hover:opacity-90"
      >
        <img
          src={embedded ? "/brand/logo-white.png" : "/brand/logo-lockup.png"}
          alt="CitrusLabs"
          className={embedded ? "h-6 w-auto sm:h-7" : "h-7 w-auto sm:h-8"}
        />
      </Link>

      <nav className="hidden items-center gap-7 text-sm text-neutral-300 md:flex">
        <Link href="/gallery" className="transition-colors hover:text-white">
          Gallery
        </Link>
        <Link href="/mobile" className="transition-colors hover:text-white">
          Mobile
        </Link>
        {user ? (
          <>
            <Link href="/vault" className="transition-colors hover:text-white">
              Vault
            </Link>
            <Link href="/account" className="transition-colors hover:text-white">
              Account
            </Link>
          </>
        ) : (
          <>
            <Link href="/#sample-pack" className="transition-colors hover:text-white">
              Sample Pack
            </Link>
            <Link href="/#pricing" className="transition-colors hover:text-white">
              Pricing
            </Link>
          </>
        )}
        <Link href="/#faq" className="transition-colors hover:text-white">
          FAQ
        </Link>
      </nav>

      <div className="flex items-center gap-3">
        {user ? (
          <PillButton href="/vault" variant="white">
            Open Vault
          </PillButton>
        ) : (
          <>
            <Link
              href="/login"
              className="hidden text-xs font-medium text-neutral-300 transition-colors hover:text-white sm:inline-block"
            >
              Sign In
            </Link>
            <PillButton href="/gallery" variant="white">
              Browse Gallery
            </PillButton>
          </>
        )}
      </div>
    </header>
  );
}
