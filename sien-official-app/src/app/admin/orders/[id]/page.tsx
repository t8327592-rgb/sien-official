import { requireAdminPage } from "@/lib/admin-page-auth";
import { OrderDetailEditor } from "@/components/admin/OrderDetailEditor";
import { BusinessOrderDetails, BusinessOrderIntake } from "@/components/admin/BusinessOrderDetails";
import { orderFilterUrl, parseOrderFilters, todayInJapan } from "@/lib/admin-order-filters";
import { loadOrderSales } from "@/lib/admin-order-sales";
import { fixedRevenueOptions } from "@/lib/order-revenue";

export const dynamic = "force-dynamic";
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";

export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string | string[] }> }) {
  await requireAdminPage();
  const [{ id }, { from }] = await Promise.all([params, searchParams]);

  // 依頼データを取得
  const record = await prisma.order.findUnique({
    where: { id },
    include: { businessContact: true, payments: { orderBy: { createdAt: "desc" } }, tracks: { orderBy: { position: "asc" } } },
  });

  if (!record) {
    notFound();
  }
  const { tracks, businessContact, ...order } = record;
  const listParams = typeof from === "string" ? Object.fromEntries(new URLSearchParams(from)) : {};
  const listUrl = new URL(orderFilterUrl(parseOrderFilters(listParams), from === undefined ? order.isArchived : listParams.archive === "1"), "http://localhost");
  if (listParams.customer === "BUSINESS" || listParams.customer === "PERSONAL") listUrl.searchParams.set("customer", listParams.customer);
  if (listParams.tests === "all" || listParams.tests === "only") listUrl.searchParams.set("tests", listParams.tests);
  if (from === undefined && order.isTest) listUrl.searchParams.set("tests", "only");

  const [sales, options] = await Promise.all([
    loadOrderSales([id]),
    prisma.option.findMany({ where: { isActive: true, category: { in: [order.serviceType, "COMMON"] } }, orderBy: [{ orderIndex: "asc" }, { id: "asc" }], select: { id: true, name: true, priceText: true } }),
  ]);

  return <OrderDetailEditor key={id} initialOrder={order} sale={sales[id]} tracks={tracks}
    availableOptions={fixedRevenueOptions(order, options)} backHref={listUrl.pathname + listUrl.search} today={todayInJapan()}
    businessBudget={businessContact?.budget}
    businessIntake={businessContact && <BusinessOrderIntake contact={businessContact} />}
    businessManagement={businessContact && <BusinessOrderDetails key={businessContact.updatedAt.toISOString()} orderId={id} contact={businessContact} />}
  />;
}
