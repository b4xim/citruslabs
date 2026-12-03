"use client";

export function CookiePreferencesButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent("citruslabs:open-consent"))}
      className="hover:text-white"
    >
      Cookie Preferences
    </button>
  );
}
