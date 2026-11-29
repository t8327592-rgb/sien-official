import Link from "next/link";
import { notFound } from "next/navigation";
import { BusinessOrderDetails } from "@/components/admin/BusinessOrderDetails";
import { OrderDetailDisclosure } from "@/components/admin/OrderDetailDisclosure";
import { OrderDetailEditor } from "@/components/admin/OrderDetailEditor";
import { OrderFinanceEditor } from "@/components/admin/OrderFinanceEditor";
import { OrderTracksEditor } from "@/components/admin/OrderTracksEditor";
import { loadOrderSales } from "@/lib/admin-order-sales";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { fixedRevenueOptions } from "@/lib/order-revenue";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const secondaryAction = "inline-flex min-h-11 items-center rounded-lg border border-stone-200 bg-white px-3 text-sm font-semibold text-stone-800 hover:border-orange-300 hover:text-orange-800";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;

  const record = await prisma.order.findUnique({
    where: { id },
    include: { businessContact: true, payments: { orderBy: { createdAt: "desc" } }, tracks: { orderBy: { position: "asc" } } },
  });

  if (!record) {
    notFound();
  }
  const { tracks, ...order } = record;

  const [sales, options] = await Promise.all([
    loadOrderSales([id]),
    prisma.option.findMany({ where: { isActive: true, category: { in: [order.serviceType, "COMMON"] } }, orderBy: [{ orderIndex: "asc" }, { id: "asc" }], select: { id: true, name: true, priceText: true } }),
  ]);

  return (
    <div className="mx-auto max-w-4xl space-y-4 pb-12">
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/admin/orders" className="text-slate-500 hover:text-slate-900 transition-colors font-bold text-sm bg-white border px-4 py-2 rounded-full shadow-sm hover:shadow">
          ← 戻る
        </Link>
        <h1 className="text-2xl font-extrabold text-slate-800">依頼詳細</h1>
      </div>

      <OrderDetailEditor
        key={order.id}
        initialOrder={order}
        sale={sales[id]}
        businessDetails={order.businessContact && (
          <BusinessOrderDetails key={`business-${order.businessContact.updatedAt.toISOString()}`} orderId={order.id} companyName={order.companyName} contact={order.businessContact} />
        )}
      >
        <nav aria-label="依頼の操作" className="flex flex-wrap items-center gap-2">
          <Link href={`/admin/estimates/new?orders=${id}`} className="inline-flex min-h-11 items-center rounded-lg bg-orange-700 px-4 text-sm font-bold text-white hover:bg-orange-800">見積書を作成</Link>
          <Link href={`/admin/estimates?order=${id}`} className={secondaryAction}>この依頼の見積書</Link>
          <Link href={`/admin/orders/${id}/feedback`} className={secondaryAction}>フィードバックメモ</Link>
        </nav>
        {tracks.length > 0 && <OrderTracksEditor orderId={order.id} orderStatus={order.status} tracks={tracks} />}
      </OrderDetailEditor>

      <OrderDetailDisclosure title="売上・入金">
        <OrderFinanceEditor key={JSON.stringify([order.id, order.status, order.price, order.options, order.serviceType])} initialOrder={order} availableOptions={fixedRevenueOptions(order, options)} />
      </OrderDetailDisclosure>
    </div>
  );
}
