import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST as publishTogglePost } from "@/app/api/admin/wallpapers/[id]/publish/route";
import { computeSuspiciousFlags } from "@/lib/admin/suspicious";

describe("Suspicious activity heuristics and library publish 404 gate", () => {
  it("flags high 24h download outliers, multi-IP sharing, disputes, and flagged entitlements", () => {
    expect(
      computeSuspiciousFlags({ downloads24h: 4, distinctIps24h: 1 })
    ).toEqual([]);

    expect(
      computeSuspiciousFlags({
        downloads24h: 42,
        distinctIps24h: 6,
        hasDispute: true,
        hasFlaggedEntitlement: true,
      })
    ).toEqual([
      "High 24h downloads (42)",
      "Multi-IP sharing (6 IPs/24h)",
      "Disputed order",
      "Entitlement flagged",
    ]);
  });

  it("returns 404 on /api/admin/wallpapers/[id]/publish for unauthorized callers", async () => {
    process.env.ADMIN_HOST = "admin.citruslabs.com";
    const req = new NextRequest(
      "https://citruslabs.com/api/admin/wallpapers/wp_1/publish",
      {
        method: "POST",
        headers: {
          host: "citruslabs.com",
          "content-type": "application/json",
        },
        body: JSON.stringify({ published: false }),
      }
    );

    const res = await publishTogglePost(req, {
      params: Promise.resolve({ id: "wp_1" }),
    });
    expect(res.status).toBe(404);
  });
});
