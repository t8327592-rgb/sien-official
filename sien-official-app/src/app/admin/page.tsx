import Link from "next/link";
import { Bell, CalendarClock, ChevronDown, Inbox } from "lucide-react";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { accountingDate, accountingParts } from "@/lib/admin-finance";
import { notificationFilters } from "@/lib/admin-notifications";
import { ACTIVE_ORDER_STATUSES, compareOrderDeadlines, confirmedDeadline, matchesOrderDue, todayInJapan } from "@/lib/admin-order-filters";
import { ORDER_STATUS_COLORS, ORDER_STATUS_LABELS, normalizeOrderStatus } from "@/lib/order-status";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

const historyDate = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const homeDate = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric", weekday: "short" });

export default async function AdminDashboard() {
  await requireAdminPage();
  const now = new Date();
  const today = todayInJapan(now);
  const { year } = accountingParts(now);
  const deliveredSince = new Date(Math.max(accountingDate(year, 0).getTime(), now.getTime() - 14 * 24 * 60 * 60 * 1000));
  const orderSelection = { id: true, clientName: true, companyName: true, songTitle: true, serviceType: true, status: true, deadline: true, createdAt: true } as const;

  const [activeOrders, failedNotificationsCount, recentOrders, deliveredOrders, recentReviews] = await Promise.all([
    prisma.order.findMany({
      where: { isArchived: false, isTest: false, status: { in: ACTIVE_ORDER_STATUSES } },
      select: orderSelection,
    }),
    prisma.notificationJob.count({ where: notificationFilters({ status: "failed" }).where }),
    prisma.order.findMany({ where: { isTest: false }, select: orderSelection, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.order.findMany({
      where: { isTest: false, status: "COMPLETED", deliveredAt: { gte: deliveredSince, lt: accountingDate(year + 1, 0) } },
      select: { id: true, clientName: true, songTitle: true, serviceType: true, deliveredAt: true },
      orderBy: { deliveredAt: "desc" },
      take: 5,
    }),
    prisma.review.findMany({ select: { id: true, name: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 3 }),
  ]);

  const priorities = [
    { label: "期限超過", count: activeOrders.filter(order => matchesOrderDue(order, "overdue", today)).length, href: "/admin/orders?due=overdue&sort=deadline", urgent: true },
    { label: "今日締切", count: activeOrders.filter(order => matchesOrderDue(order, "today", today)).length, href: "/admin/orders?due=today&sort=deadline" },
    { label: "新規未対応", count: activeOrders.filter(order => order.status === "PENDING").length, href: "/admin/orders?status=PENDING&sort=deadline" },
  ];
  const upcomingOrders = activeOrders
    .flatMap(order => {
      const deadline = confirmedDeadline(order.deadline);
      return deadline ? [{ ...order, deadline }] : [];
    })
    .sort(compareOrderDeadlines)
    .slice(0, 5);

  const activities = [
    ...recentOrders.filter(order => order.status !== "COMPLETED").map(order => ({
      key: `order-${order.id}`, label: "依頼受付", detail: `${order.clientName}様 · ${order.songTitle || order.serviceType}`, date: order.createdAt, href: `/admin/orders/${order.id}`,
    })),
    ...deliveredOrders.flatMap(order => order.deliveredAt ? [{
      key: `delivery-${order.id}`, label: "納品完了", detail: `${order.clientName}様 · ${order.songTitle || order.serviceType}`, date: order.deliveredAt, href: `/admin/orders/${order.id}`,
    }] : []),
    ...recentReviews.map(review => ({
      key: `review-${review.id}`, label: "レビュー投稿", detail: `${review.name}様`, date: review.createdAt, href: "/admin/reviews",
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, 5);

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-8">
      <header className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h1 className="text-2xl font-bold text-slate-900">ホーム</h1>
        <time dateTime={today} className="text-sm text-slate-600">{homeDate.format(now)}</time>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white px-3 py-3 sm:px-5" aria-labelledby="admin-priorities">
        <h2 id="admin-priorities" className="px-1 text-sm font-semibold text-slate-900">今日の対応</h2>
        <div className="mt-2 grid grid-cols-3 gap-1 sm:gap-2">
          {priorities.map(({ label, count, href, urgent }) => (
            <Link key={href} href={href} className="flex min-w-0 flex-col gap-1 rounded-lg px-1 py-2 hover:bg-orange-50 min-[360px]:px-2 sm:px-3">
              <span className="text-sm font-medium whitespace-nowrap text-slate-700">{label}</span>
              <span className={`text-2xl leading-none font-bold tabular-nums ${count === 0 ? "text-slate-500" : urgent ? "text-red-700" : "text-slate-900"}`}>
                {count}<span className="ml-1 text-xs font-medium">件</span>
              </span>
            </Link>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 border-t border-slate-100 px-1 text-sm">
          <Link href="/admin/orders?status=ESTIMATING&sort=deadline" className="py-2 text-slate-700 hover:text-orange-800 hover:underline">見積・連絡待ち <strong>{activeOrders.filter(order => order.status === "ESTIMATING").length}件</strong></Link>
          <Link href="/admin/orders?status=WAITING_PAYMENT&sort=deadline" className="py-2 text-slate-700 hover:text-orange-800 hover:underline">入金待ち <strong>{activeOrders.filter(order => order.status === "WAITING_PAYMENT").length}件</strong></Link>
          {failedNotificationsCount > 0 && (
            <Link href="/admin/notifications?status=failed" className="inline-flex items-center gap-1.5 py-2 font-semibold text-red-700 hover:underline">
              <Bell aria-hidden="true" className="size-4" /> 通知失敗 {failedNotificationsCount}件
            </Link>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white px-4 sm:px-5" aria-labelledby="admin-upcoming">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 id="admin-upcoming" className="flex items-center gap-2 py-3 text-sm font-semibold text-slate-900"><CalendarClock aria-hidden="true" className="size-4 text-slate-500" />納期が近い案件</h2>
          <Link href="/admin/orders?sort=deadline" className="inline-flex min-h-11 items-center text-sm font-semibold text-orange-800 hover:underline">依頼一覧へ</Link>
        </div>
        {upcomingOrders.length > 0 ? (
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {upcomingOrders.map(order => {
              const status = normalizeOrderStatus(order.status);
              const overdue = order.deadline < today;
              const todayDeadline = order.deadline === today;
              return (
                <li key={order.id}>
                  <Link href={`/admin/orders/${order.id}`} className="-mx-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 rounded-md px-2 py-2.5 hover:bg-slate-50 sm:grid-cols-[minmax(0,1fr)_auto_6.5rem] sm:gap-x-5">
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-slate-900">{order.songTitle || "案件名未定"}</span>
                      <span className="block truncate text-xs text-slate-600">{order.companyName || order.clientName} 様</span>
                    </span>
                    <span className="text-right text-sm">
                      {overdue && <span className="block font-semibold text-red-700">期限超過</span>}
                      {todayDeadline && <span className="block font-semibold text-orange-800">今日締切</span>}
                      <time dateTime={order.deadline} className={overdue || todayDeadline ? "text-xs text-slate-600" : "font-medium text-slate-700"}>{order.deadline.replaceAll("-", "/")}</time>
                    </span>
                    <span className={`mt-1 w-fit rounded border px-2 py-0.5 text-xs font-medium sm:mt-0 sm:justify-self-end ${ORDER_STATUS_COLORS[status] || "border-slate-200 text-slate-600"}`}>{ORDER_STATUS_LABELS[status] || status}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : <p className="border-t border-slate-100 py-5 text-sm text-slate-600">進行中で納期が確定している案件はありません。</p>}
      </section>

      <details className="group rounded-xl border border-slate-200 bg-white px-4 sm:px-5">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-slate-800 [&::-webkit-details-marker]:hidden">
          <Inbox aria-hidden="true" className="size-4 text-slate-500" /> 最近の履歴 <ChevronDown aria-hidden="true" className="ml-auto size-4 text-slate-500 group-open:rotate-180" />
        </summary>
        <div className="grid gap-5 border-t border-slate-100 pt-3 pb-4 sm:grid-cols-2">
          <section>
            <h2 className="text-sm font-semibold text-slate-900">最新の依頼</h2>
            {recentOrders.length > 0 ? (
              <ul className="mt-1 divide-y divide-slate-100">
                {recentOrders.map(order => (
                  <li key={order.id}>
                    <Link href={`/admin/orders/${order.id}`} className="-mx-2 block rounded-md px-2 py-2 text-sm hover:bg-slate-50">
                      <span className="block truncate font-medium text-slate-800">{order.companyName || order.clientName} 様 · {order.songTitle || order.serviceType}</span>
                      <span className="text-xs text-slate-600">{ORDER_STATUS_LABELS[normalizeOrderStatus(order.status)] || order.status} · <time dateTime={order.createdAt.toISOString()}>{historyDate.format(order.createdAt)}</time></span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-slate-600">最近の依頼はありません。</p>}
          </section>
          <section>
            <h2 className="text-sm font-semibold text-slate-900">アクティビティ</h2>
            {activities.length > 0 ? (
              <ul className="mt-1 divide-y divide-slate-100">
                {activities.map(activity => (
                  <li key={activity.key}>
                    <Link href={activity.href} className="-mx-2 block rounded-md px-2 py-2 text-sm hover:bg-slate-50">
                      <span className="block truncate font-medium text-slate-800">{activity.label} · {activity.detail}</span>
                      <time dateTime={activity.date.toISOString()} className="text-xs text-slate-600">{historyDate.format(activity.date)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-sm text-slate-600">アクティビティはありません。</p>}
          </section>
        </div>
      </details>
    </div>
  );
}
