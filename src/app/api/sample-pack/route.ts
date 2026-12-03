import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

const SamplePackSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").toLowerCase(),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = SamplePackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid email address." },
        { status: 400 }
      );
    }

    await prisma.emailSignup.upsert({
      where: { email: parsed.data.email },
      update: {},
      create: {
        email: parsed.data.email,
        source: "sample_pack",
      },
    });

    return NextResponse.json({
      ok: true,
      message: "Sample pack unlocked. Preview all 6 complimentary paintings in the gallery.",
      galleryUrl: "/gallery?tier=FREE",
    });
  } catch (err) {
    console.error("Sample pack signup failed:", err);
    return NextResponse.json(
      { error: "Could not register your email right now. Please try again." },
      { status: 500 }
    );
  }
}
