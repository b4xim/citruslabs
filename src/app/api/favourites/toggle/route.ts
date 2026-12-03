import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser, verifySameOriginCsrf } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

const ToggleFavouriteSchema = z.object({
  wallpaperId: z.string().trim().min(1),
});

export async function POST(req: NextRequest) {
  if (!verifySameOriginCsrf(req)) {
    return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  }

  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const parsed = ToggleFavouriteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid wallpaper ID." }, { status: 400 });
  }

  const key = {
    userId: user.id,
    wallpaperId: parsed.data.wallpaperId,
  };

  const existing = await prisma.favourite.findUnique({
    where: { userId_wallpaperId: key },
  });

  if (existing) {
    await prisma.favourite.delete({
      where: { userId_wallpaperId: key },
    });
    return NextResponse.json({ favourited: false });
  }

  await prisma.favourite.create({
    data: key,
  });
  return NextResponse.json({ favourited: true });
}
