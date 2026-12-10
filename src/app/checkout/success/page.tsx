import type { Metadata } from "next";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";
import { OrderStatusPoller } from "@/components/OrderStatusPoller";
import { prisma } from "@/lib/db";
import { fromPrismaProvider } from "@/lib/payments";
import { buildPageMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata: Metadata = buildPageMetadata({
  title: "Order Status",
  description: "CitrusLabs payment confirmation and membership activation.",
  path: "/checkout/success",
  robotsMode: "noindex-nofollow",
});

interface SuccessPageProps {
  searchParams: Promise<{ orderId?: string }>;
}

export default async function CheckoutSuccessPage({
  searchParams,
}: SuccessPageProps) {
  const { orderId = "" } = await searchParams;

  let initialData: {
    orderId: string;
    provider: string;
    tier: "STARTER" | "PRO";
    amount: number;
    currency: string;
    status: "pending" | "paid" | "failed" | "refunded" | "disputed";
    paidAt: string | null;
  } | null = null;

  if (orderId) {
    try {
      const order = await prisma.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          provider: true,
          tier: true,
          amount: true,
          currency: true,
          status: true,
          paidAt: true,
        },
      });
      if (order) {
        initialData = {
          orderId: order.id,
          provider: fromPrismaProvider(order.provider),
          tier: order.tier,
          amount: order.amount,
          currency: order.currency,
          status: order.status.toLowerCase() as any,
          paidAt: order.paidAt?.toISOString() ?? null,
        };
      }
    } catch {
      initialData = null;
    }
  }

  return (
    <main className="min-h-screen bg-[#0B0B0B] text-white">
      <Navbar />
      <section className="mx-auto max-w-2xl px-6 pb-20 pt-10">
        <OrderStatusPoller orderId={orderId} initialData={initialData} />
      </section>
      <Footer />
    </main>
  );
}
