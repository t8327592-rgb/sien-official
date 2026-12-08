import Link from "next/link";
import { Bell, CalendarClock, CalendarDays, ChevronDown, ChevronRight, Clock3, FileText, Inbox, TriangleAlert, Wallet } from "lucide-react";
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
  const orderSelection = { id: true, clientName: true, companyName: true, songTitle: true, serviceType: true, status: true, formalDeadline: true, createdAt: true } as const;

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
    { label: "期限超過", count: activeOrders.filter(order => matchesOrderDue(order, "overdue", today)).length, href: "/admin/orders?due=overdue&sort=deadline", icon: TriangleAlert, tone: "overdue" },
    { label: "今日締切", count: activeOrders.filter(order => matchesOrderDue(order, "today", today)).length, href: "/admin/orders?due=today&sort=deadline", icon: Clock3, tone: "today" },
    { label: "新規未対応", count: activeOrders.filter(order => order.status === "PENDING").length, href: "/admin/orders?status=PENDING&sort=deadline", icon: Inbox, tone: "neutral" },
  ];
  const waiting = [
    { label: "見積・連絡待ち", count: activeOrders.filter(order => order.status === "ESTIMATING").length, href: "/admin/orders?status=ESTIMATING&sort=deadline", icon: FileText },
    { label: "入金待ち", count: activeOrders.filter(order => order.status === "WAITING_PAYMENT").length, href: "/admin/orders?status=WAITING_PAYMENT&sort=deadline", icon: Wallet },
  ];
  const upcomingOrders = activeOrders
    .flatMap(order => {
      const formalDeadline = confirmedDeadline(order.formalDeadline);
      return formalDeadline ? [{ ...order, formalDeadline }] : [];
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
    <div className="mx-auto max-w-6xl space-y-5 sm:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-stone-200 pb-4 sm:pb-5">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-stone-900 sm:text-4xl">ホーム</h1>
        <time dateTime={today} className="inline-flex items-center gap-2 rounded-full border border-stone-200 bg-white px-3 py-1.5 text-sm font-medium text-stone-700">
          <CalendarDays aria-hidden="true" className="size-4 text-orange-700" />{homeDate.format(now)}
        </time>
      </header>

      <section aria-labelledby="admin-priorities">
        <div className="mb-2.5 flex min-h-8 flex-wrap items-center justify-between gap-x-3 sm:mb-3">
          <h2 id="admin-priorities" className="text-base font-bold text-stone-900">今日の対応</h2>
          {failedNotificationsCount > 0 && (
            <Link href="/admin/notifications?status=failed" className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 text-sm font-semibold text-red-800 hover:border-red-400">
              <Bell aria-hidden="true" className="size-4 shrink-0" /><span>通知失敗 {failedNotificationsCount}件</span>
            </Link>
          )}
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:gap-3">
          {priorities.map(({ label, count, href, icon: Icon, tone }) => {
            const overdue = tone === "overdue" && count > 0;
            const todayCard = tone === "today";
            return (
              <Link key={href} href={href} className={`group flex min-w-0 flex-col gap-1.5 rounded-xl border px-2 py-2.5 shadow-xs transition-colors sm:gap-2 sm:rounded-2xl sm:px-4 sm:py-3.5 ${overdue ? "border-red-200 bg-red-50 hover:border-red-400" : todayCard ? "border-orange-200 bg-orange-50/80 hover:border-orange-400" : "border-stone-200 bg-white hover:border-orange-300"}`}>
                <span className="flex items-center justify-between gap-1">
                  <span className={`grid size-7 place-items-center rounded-lg sm:size-8 ${overdue ? "bg-red-100 text-red-700" : todayCard ? "bg-orange-100 text-orange-800" : "bg-stone-100 text-stone-600"}`}><Icon aria-hidden="true" className="size-4" /></span>
                  <ChevronRight aria-hidden="true" className="size-3.5 text-stone-500 group-hover:text-orange-800 sm:size-4" />
                </span>
                <span className="text-[0.8125rem] leading-5 font-semibold whitespace-nowrap text-stone-700 sm:text-sm">{label}</span>
                <span className={`text-[1.625rem] leading-none font-bold tabular-nums sm:text-4xl ${overdue ? "text-red-800" : count === 0 ? "text-stone-500" : "text-stone-900"}`}>
                  {count}<span className="ml-1 text-xs font-medium text-stone-600">件</span>
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,0.43fr)] xl:items-start xl:gap-5">
        <section className="min-w-0 rounded-2xl border border-stone-200 bg-white px-3 shadow-xs sm:px-5" aria-labelledby="admin-upcoming">
          <div className="flex flex-wrap items-center justify-between gap-x-3 py-1.5 sm:py-2">
            <h2 id="admin-upcoming" className="flex min-h-10 items-center gap-2 text-base font-bold text-stone-900"><CalendarClock aria-hidden="true" className="size-4 shrink-0 text-orange-700" />納期が近い案件</h2>
            <Link href="/admin/orders?sort=deadline" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-orange-800 hover:underline">依頼一覧へ<ChevronRight aria-hidden="true" className="size-3.5" /></Link>
          </div>
          {upcomingOrders.length > 0 ? (
            <ul className="divide-y divide-stone-100 border-t border-stone-100">
              {upcomingOrders.map(order => {
                const status = normalizeOrderStatus(order.status);
                const overdue = order.formalDeadline < today;
                const todayDeadline = order.formalDeadline === today;
                return (
                  <li key={order.id}>
                    <Link href={`/admin/orders/${order.id}`} className="-mx-1 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg px-1 py-2.5 hover:bg-stone-50 sm:-mx-2 sm:grid-cols-[minmax(0,1fr)_auto_5rem] sm:gap-x-4 sm:px-2">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-stone-900">{order.songTitle || "案件名未定"}</span>
                        <span className="block truncate text-xs text-stone-600">{order.companyName || order.clientName} 様</span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        {overdue && <span className="block font-semibold text-red-700">期限超過</span>}
                        {todayDeadline && <span className="block font-semibold text-orange-800">今日締切</span>}
                        <time dateTime={order.formalDeadline} className={overdue || todayDeadline ? "text-xs text-stone-600" : "font-medium text-stone-700"}>{order.formalDeadline.replaceAll("-", "/")}</time>
                      </span>
                      <span className={`mt-1 w-fit rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap sm:mt-0 sm:justify-self-end ${ORDER_STATUS_COLORS[status] || "border-stone-200 text-stone-600"}`}>{ORDER_STATUS_LABELS[status] || status}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="border-t border-stone-100 py-5 text-sm text-stone-600">進行中で納期が確定している案件はありません。</p>}
        </section>

        <section className="min-w-0 rounded-2xl border border-stone-200 bg-white px-3 shadow-xs sm:px-5" aria-labelledby="admin-waiting">
          <h2 id="admin-waiting" className="flex min-h-[3.5rem] items-center text-base font-bold text-stone-900 sm:min-h-[3.75rem]">対応状況</h2>
          <ul className="divide-y divide-stone-100 border-t border-stone-100">
            {waiting.map(({ label, count, href, icon: Icon }) => (
              <li key={href}>
                <Link href={href} className="-mx-1 flex min-h-12 items-center gap-2.5 rounded-lg px-1 text-sm text-stone-800 hover:bg-stone-50 sm:-mx-2 sm:px-2">
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-stone-500" />
                  <span className="flex-1 font-medium">{label}</span><strong className="tabular-nums">{count}件</strong>
                  <ChevronRight aria-hidden="true" className="size-3.5 text-stone-500" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <details className="group rounded-2xl border border-stone-200 bg-white px-3 shadow-xs sm:px-5">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-stone-800 [&::-webkit-details-marker]:hidden">
          <Inbox aria-hidden="true" className="size-4 text-stone-500" /> 最近の履歴 <ChevronDown aria-hidden="true" className="ml-auto size-4 text-stone-500 group-open:rotate-180" />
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
