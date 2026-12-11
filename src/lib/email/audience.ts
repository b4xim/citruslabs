export interface SyncAudienceContactInput {
  email: string;
  name?: string | null;
  subscribed: boolean;
  fetchFn?: typeof fetch;
}

export interface SyncAudienceContactResult {
  synced: boolean;
  reason?: "not_configured" | "test_env" | "http_error" | "network_error";
  status?: number;
}

export function isResendAudienceConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY?.trim() && process.env.RESEND_AUDIENCE_ID?.trim()
  );
}

export function parseContactNameParts(name?: string | null): {
  firstName?: string;
  lastName?: string;
} {
  const cleaned = name?.trim() ?? "";
  if (!cleaned) return {};
  const parts = cleaned.split(/\s+/);
  const firstName = parts[0];
  const lastName = parts.length > 1 ? parts.slice(1).join(" ") : undefined;
  return {
    firstName,
    ...(lastName ? { lastName } : {}),
  };
}

/**
 * Adds or updates a promotional contact in the configured Resend Audience.
 * Never throws so registration and account updates remain resilient.
 */
export async function syncResendAudienceContact(
  input: SyncAudienceContactInput
): Promise<SyncAudienceContactResult> {
  if (process.env.VITEST && !input.fetchFn) {
    return { synced: false, reason: "test_env" };
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  const audienceId = process.env.RESEND_AUDIENCE_ID?.trim();
  if (!apiKey || !audienceId) {
    return { synced: false, reason: "not_configured" };
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  if (!normalizedEmail) {
    return { synced: false, reason: "not_configured" };
  }

  const { firstName, lastName } = parseContactNameParts(input.name);
  const doFetch = input.fetchFn ?? fetch;

  try {
    const res = await doFetch(
      `https://api.resend.com/audiences/${encodeURIComponent(audienceId)}/contacts`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: normalizedEmail,
          ...(firstName ? { first_name: firstName } : {}),
          ...(lastName ? { last_name: lastName } : {}),
          unsubscribed: !input.subscribed,
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(
        `[email:audience] Resend contact sync failed [HTTP ${res.status}]: ${errText.slice(0, 200)}`
      );
      return { synced: false, reason: "http_error", status: res.status };
    }

    return { synced: true, status: res.status };
  } catch (err) {
    console.warn(
      "[email:audience] Resend contact sync network error:",
      err instanceof Error ? err.message : String(err)
    );
    return { synced: false, reason: "network_error" };
  }
}
