"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  captureFirstTouchAttributionIfConsented,
  ConsentChoice,
  readConsentChoice,
  trackClientEvent,
  writeConsentChoice,
} from "@/lib/analytics/client";

const TRACKED_PREFIXES = [
  "/",
  "/gallery",
  "/checkout",
  "/vault",
  "/login",
  "/terms",
  "/privacy",
  "/refund-policy",
  "/licence",
  "/contact",
];

function isTrackedPublicPath(pathname: string): boolean {
  if (pathname.startsWith("/admin") || pathname.startsWith("/api")) return false;
  return TRACKED_PREFIXES.some(
    (p) => pathname === p || (p !== "/" && pathname.startsWith(`${p}/`))
  );
}

export function ConsentAndTracker() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<ConsentChoice>("unset");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    setConsent(readConsentChoice());

    const openListener = () => setConsent("unset");
    window.addEventListener("citruslabs:open-consent", openListener);
    return () =>
      window.removeEventListener("citruslabs:open-consent", openListener);
  }, []);

  useEffect(() => {
    if (!mounted || consent !== "granted") return;
    if (!pathname || !isTrackedPublicPath(pathname)) return;

    captureFirstTouchAttributionIfConsented();
    trackClientEvent({ eventType: "page_view", path: pathname });
  }, [mounted, consent, pathname]);

  if (!mounted || !pathname || pathname.startsWith("/admin")) {
    return null;
  }

  if (consent !== "unset") {
    return null;
  }

  function choose(choice: "granted" | "denied") {
    writeConsentChoice(choice);
    setConsent(choice);
    if (choice === "granted" && isTrackedPublicPath(pathname)) {
      captureFirstTouchAttributionIfConsented();
      trackClientEvent({ eventType: "page_view", path: pathname });
    }
  }

  return (
    <div
      role="dialog"
      aria-label="Privacy and analytics consent"
      className="fixed bottom-4 right-4 z-50 max-w-sm rounded-2xl border border-white/15 bg-[#151515]/95 p-5 text-xs text-neutral-300 shadow-2xl backdrop-blur-md"
    >
      <p className="font-semibold text-white">Privacy &amp; Analytics Consent</p>
      <p className="mt-1.5 leading-relaxed text-neutral-400">
        We use strictly necessary cookies for login/checkout. With your
        permission, we also store anonymous first-touch referral metrics (no IP
        addresses or third-party trackers).{" "}
        <span className="text-neutral-500">(EU consent wording — subject to legal review.)</span>
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => choose("granted")}
          className="rounded-full bg-[#FF5416] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#FF672F]"
        >
          Accept Analytics
        </button>
        <button
          type="button"
          onClick={() => choose("denied")}
          className="rounded-full border border-white/15 bg-[#222222] px-4 py-1.5 text-xs font-medium text-neutral-200 hover:border-white/30"
        >
          Essential Only
        </button>
      </div>
    </div>
  );
}
