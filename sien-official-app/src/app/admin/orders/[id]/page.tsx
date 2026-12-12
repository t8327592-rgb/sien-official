import { requireAdminPage } from "@/lib/admin-page-auth";
import { OrderDetailEditor } from "@/components/admin/OrderDetailEditor";
import { BusinessOrderDetails, BusinessOrderIntake } from "@/components/admin/BusinessOrderDetails";
import { orderFilterUrl, parseOrderFilters, todayInJapan } from "@/lib/admin-order-filters";
import { loadOrderSales } from "@/lib/admin-order-sales";
import { fixedRevenueOptions } from "@/lib/order-revenue";
import { mixRequestSummary } from "@/lib/mix-intake-summary";
import { orderQuoteBasis } from "@/lib/order-quote";
import { estimateTotals, validateEstimate } from "@/lib/estimates";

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

  const [sales, options, receipt, latestEstimate] = await Promise.all([
    loadOrderSales([id]),
    prisma.option.findMany({ where: { isActive: true, category: { in: [order.serviceType, "COMMON"] } }, orderBy: [{ orderIndex: "asc" }, { id: "asc" }], select: { id: true, name: true, priceText: true } }),
    prisma.submissionReceipt.findUnique({ where: { entityType_entityId: businessContact
      ? { entityType: "BUSINESS", entityId: businessContact.id }
      : { entityType: "ORDER", entityId: id } }, select: { quote: true, termsVersion: true, consentedAt: true } }),
    prisma.estimate.findFirst({
      where: { orders: { some: { orderId: id } } },
      orderBy: [{ createdAt: "desc" }, { revision: "desc" }],
      select: { id: true, content: true, _count: { select: { orders: true } } },
    }),
  ]);
  const quote = businessContact ? undefined : receipt?.quote;
  const quoteDetails = quote && typeof quote === "object" && !Array.isArray(quote) ? quote : undefined;
  const mixIntake = order.serviceType === "MIX" && !tracks.length && quoteDetails
    ? { summary: mixRequestSummary(quoteDetails.mixRequest), review: quoteDetails.mixReview === true } : undefined;
  let savedDiscount: { amount: number; shared: boolean; estimateId: string } | undefined;
  if (latestEstimate) {
    try {
      const { discount } = estimateTotals(validateEstimate(latestEstimate.content));
      if (discount > 0) savedDiscount = { amount: discount, shared: latestEstimate._count.orders > 1, estimateId: latestEstimate.id };
    } catch {
      // An older snapshot can still be reached from the saved estimate list.
    }
  }

  return <OrderDetailEditor key={id} initialOrder={order} sale={sales[id]} tracks={tracks} mixIntake={mixIntake} cutupDurations={quoteDetails?.cutupDurations}
    availableOptions={fixedRevenueOptions(order, options)} backHref={listUrl.pathname + listUrl.search} today={todayInJapan()}
    intakeQuoteBasis={orderQuoteBasis(quote, { basePrice: null, optionPrice: null })}
    consent={receipt ? { termsVersion: receipt.termsVersion, consentedAt: receipt.consentedAt } : null}
    savedDiscount={savedDiscount}
    businessRequestedDeadline={businessContact?.deadline}
    businessBudget={businessContact?.budget}
    businessIntake={businessContact && <BusinessOrderIntake contact={businessContact} current={order} />}
    businessManagement={businessContact && <BusinessOrderDetails key={businessContact.updatedAt.toISOString()} orderId={id} contact={businessContact} />}
  />;
}
