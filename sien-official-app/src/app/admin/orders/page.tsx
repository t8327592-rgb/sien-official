import { requireAdminPage } from "@/lib/admin-page-auth";
import { prisma } from "@/lib/prisma";
import { OrderListView } from "@/components/admin/OrderListClient";
import { parseOrderFilters, todayInJapan } from "@/lib/admin-order-filters";
import { orderQuoteBasis } from "@/lib/order-quote";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireAdminPage();
  const params = await searchParams;
  const archived = params.archive === "1";
  const filters = parseOrderFilters(params);
  const customer = params.customer === "BUSINESS" || params.customer === "PERSONAL" ? params.customer : "ALL";
  const tests = params.tests === "only" || params.tests === "all" ? params.tests : "hide";
  const records = await prisma.order.findMany({
    where: { isArchived: archived, ...(tests === "only" ? { isTest: true } : tests === "all" ? {} : { isTest: false }), ...(customer === "ALL" ? {} : { customerType: customer }) },
    orderBy: { createdAt: "desc" },
    include: { tracks: { select: { songTitle: true } } },
  });

  const trackTitles: Record<string, string[]> = {};
  const orders = records.map(({ tracks, ...order }) => {
    if (tracks.length) trackTitles[order.id] = tracks.map(track => track.songTitle);
    return order;
  });
  const receipts = orders.length ? await prisma.submissionReceipt.findMany({
    where: { entityType: "ORDER", entityId: { in: orders.map(order => order.id) } },
    select: { entityId: true, quote: true },
  }) : [];
  const receiptQuotes = new Map(receipts.map(receipt => [receipt.entityId, receipt.quote]));
  const quoteBases = Object.fromEntries(orders.map(order => [order.id, orderQuoteBasis(receiptQuotes.get(order.id), order)]));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <h1 className="text-3xl font-bold text-slate-900">ご依頼管理</h1>
      </div>

      <OrderListView key={archived ? "archived" : "current"} filterKey={JSON.stringify([filters, tests, customer])} initialOrders={orders} trackTitles={trackTitles} quoteBases={quoteBases} archived={archived} initialFilters={filters} customer={customer} tests={tests} today={todayInJapan()} />
    </div>
  );
}
