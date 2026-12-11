import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, verifySameOriginCsrf } from "@/lib/auth/session";
import { prisma } from "@/lib/db";
import { syncResendAudienceContact } from "@/lib/email/audience";

const MarketingPreferenceSchema = z.object({
  marketingOptIn: z.boolean(),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = MarketingPreferenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "marketingOptIn boolean is required." },
      { status: 400 }
    );
  }

  const { marketingOptIn } = parsed.data;

  await prisma.user.update({
    where: { id: user.id },
    data: {
      marketingOptIn,
      marketingOptInAt: marketingOptIn ? new Date() : null,
    },
  });

  await prisma.emailSignup
    .updateMany({
      where: { email: user.email.toLowerCase() },
      data: { marketingOptIn },
    })
    .catch(() => {});

  const syncResult = await syncResendAudienceContact({
    email: user.email,
    name: user.name,
    subscribed: marketingOptIn,
  });

  return NextResponse.json({
    ok: true,
    marketingOptIn,
    audienceSynced: syncResult.synced,
  });
}
