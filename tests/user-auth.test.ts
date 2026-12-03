import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET as googleCallbackGet } from "@/app/api/auth/google/callback/route";
import { GET as googleAuthGet } from "@/app/api/auth/google/route";
import { hashPassword } from "@/lib/auth/password";
import {
  authenticateUserWithPassword,
  GOOGLE_OAUTH_COOKIE_NAME,
  registerUserWithEmail,
  sanitizeNextRedirect,
} from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const originalEnv = { ...process.env };

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...originalEnv };
});

describe("User email registration, password login, and Google OAuth", () => {
  it("sanitizes post-login redirect paths safely", () => {
    expect(sanitizeNextRedirect("/vault")).toBe("/vault");
    expect(sanitizeNextRedirect("/gallery?tier=FREE")).toBe("/gallery?tier=FREE");
    expect(sanitizeNextRedirect("https://evil.com")).toBe("/vault");
    expect(sanitizeNextRedirect("//evil.com/phish")).toBe("/vault");
    expect(sanitizeNextRedirect("/api/auth/logout")).toBe("/vault");
  });

  it("registers new users, allows checkout-only users to claim password, and prevents duplicate overwrite", async () => {
    const createSessionSpy = vi
      .spyOn(prisma.session, "create")
      .mockResolvedValue({} as never);

    // 1. Fresh registration
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce(null);
    const userCreateSpy = vi
      .spyOn(prisma.user, "create")
      .mockResolvedValueOnce({ id: "usr_new" } as never);

    const resNew = await registerUserWithEmail({
      email: "buyer@example.com",
      password: "StrongPassword123",
      name: "Buyer",
    });
    expect(resNew.ok).toBe(true);
    expect(userCreateSpy).toHaveBeenCalledOnce();
    expect(createSessionSpy).toHaveBeenCalledOnce();

    // 2. Existing buyer without password sets password safely
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "usr_checkout",
      passwordHash: null,
      name: null,
    } as never);
    const userUpdateSpy = vi
      .spyOn(prisma.user, "update")
      .mockResolvedValueOnce({ id: "usr_checkout" } as never);

    const resClaim = await registerUserWithEmail({
      email: "paid@example.com",
      password: "StrongPassword123",
    });
    expect(resClaim.ok).toBe(true);
    if (resClaim.ok) expect(resClaim.userId).toBe("usr_checkout");
    expect(userUpdateSpy).toHaveBeenCalledOnce();

    // 3. Existing account with password returns 409 conflict
    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "usr_existing",
      passwordHash: hashPassword("AlreadySet123"),
      name: "Alice",
    } as never);
    const resDup = await registerUserWithEmail({
      email: "alice@example.com",
      password: "StrongPassword123",
    });
    expect(resDup).toMatchObject({ ok: false, status: 409 });
  });

  it("authenticates users with valid scrypt password and rejects invalid credentials", async () => {
    const hash = hashPassword("CorrectHorseBattery");
    vi.spyOn(prisma.session, "create").mockResolvedValue({} as never);

    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "usr_1",
      passwordHash: hash,
    } as never);
    const okRes = await authenticateUserWithPassword({
      email: "user@example.com",
      password: "CorrectHorseBattery",
    });
    expect(okRes.ok).toBe(true);

    vi.spyOn(prisma.user, "findUnique").mockResolvedValueOnce({
      id: "usr_1",
      passwordHash: hash,
    } as never);
    const badRes = await authenticateUserWithPassword({
      email: "user@example.com",
      password: "WrongPassword",
    });
    expect(badRes.ok).toBe(false);
  });

  it("handles unconfigured Google OAuth gracefully and generates PKCE redirect when configured", async () => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    const resUnconf = await googleAuthGet(
      new NextRequest("http://localhost:3000/api/auth/google?next=/vault")
    );
    expect(resUnconf.status).toBe(307);
    expect(resUnconf.headers.get("location")).toContain(
      "error=google_not_configured"
    );

    process.env.GOOGLE_CLIENT_ID = "test-google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "test-google-client-secret";
    process.env.APP_URL = "http://localhost:3000";

    const resConf = await googleAuthGet(
      new NextRequest("http://localhost:3000/api/auth/google?next=/gallery?tier=FREE")
    );
    expect(resConf.status).toBe(307);
    const loc = resConf.headers.get("location") ?? "";
    expect(loc).toContain("https://accounts.google.com/o/oauth2/v2/auth");
    expect(loc).toContain("code_challenge_method=S256");
    expect(resConf.cookies.get(GOOGLE_OAUTH_COOKIE_NAME)?.value).toBeTruthy();

    // Callback rejects mismatched state cookie
    const badCb = new NextRequest(
      "http://localhost:3000/api/auth/google/callback?code=abc&state=wrongstate",
      {
        headers: {
          cookie: `${GOOGLE_OAUTH_COOKIE_NAME}=${Buffer.from(
            JSON.stringify({ state: "realstate", codeVerifier: "ver", next: "/vault" })
          ).toString("base64url")}`,
        },
      }
    );
    const resBadCb = await googleCallbackGet(badCb);
    expect(resBadCb.status).toBe(307);
    expect(resBadCb.headers.get("location")).toContain("error=google_state");
  });
});
