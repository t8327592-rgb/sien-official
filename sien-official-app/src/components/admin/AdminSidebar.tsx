"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { ExternalLink, House, Inbox, LayoutTemplate, LogOut, Settings, Wallet } from "lucide-react";
import { SITE_ADMIN_GROUPS } from "@/lib/admin-site-navigation";
import type { ReactNode } from "react";

const orderLinks = [
  { href: "/admin/orders", label: "依頼一覧" },
  { href: "/admin/estimates", label: "見積書" },
];
const financeLinks = [
  { href: "/admin/sales", label: "売上サマリー" },
  { href: "/admin/finance", label: "売上・経費管理" },
  { href: "/admin/pxstudio", label: "PXstudio" },
];
const settingsLinks = [
  { href: "/admin/settings", label: "システム設定" },
  { href: "/admin/notifications", label: "通知の配送状況" },
];
const orderDetailPath = /^\/admin\/orders\/[^/]+\/?$/;

const sections = [
  { href: "/admin", label: "ホーム", icon: House, paths: ["/admin"] },
  { href: "/admin/orders", label: "依頼", icon: Inbox, paths: [...orderLinks.map(link => link.href), "/admin/business"], links: orderLinks },
  { href: "/admin/sales", label: "会計", icon: Wallet, paths: financeLinks.map(link => link.href), links: financeLinks },
  { href: "/admin/site", label: "サイト運営", icon: LayoutTemplate, paths: ["/admin/site", ...SITE_ADMIN_GROUPS.flatMap(group => group.links.map(link => link.href))] },
  { href: "/admin/settings", label: "設定", icon: Settings, paths: settingsLinks.map(link => link.href), links: settingsLinks },
];

function matchesPath(pathname: string, href: string) {
  return pathname === href || (href !== "/admin" && pathname.startsWith(`${href}/`));
}

export function AdminFrame({ pendingOrdersCount, children }: { pendingOrdersCount: number; children: ReactNode }) {
  const pathname = usePathname();
  const orderDetail = orderDetailPath.test(pathname);
  return (
    <div className={`flex h-dvh flex-col overflow-hidden bg-[#f7f6f3] ${orderDetail ? "" : "md:flex-row"}`}>
      <AdminSidebar pendingOrdersCount={pendingOrdersCount} horizontal={orderDetail} />
      <div id="admin-content" className={`min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto ${orderDetail ? "p-3 sm:px-6 sm:py-5" : "p-4 md:px-7 md:py-6 xl:px-9 xl:py-8"}`}>
        {children}
      </div>
    </div>
  );
}

function AdminSidebar({ pendingOrdersCount, horizontal }: { pendingOrdersCount: number; horizontal: boolean }) {
  const pathname = usePathname();
  const Container = horizontal ? "header" : "aside";

  return (
    <Container className={`relative z-10 grid shrink-0 grid-cols-[1fr_auto] items-center border-b border-stone-200 bg-white ${horizontal ? "lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:gap-4 lg:px-4" : "md:flex md:w-52 md:flex-col md:items-stretch md:border-r md:border-b-0"}`}>
      <Link href="/admin" className={`flex min-h-12 min-w-0 items-center gap-2.5 px-4 ${horizontal ? "lg:min-h-14 lg:px-2" : "md:min-h-[4.5rem] md:border-b md:border-stone-100"}`} aria-label="SIEN 管理画面のホーム">
        <Image width={851} height={200} src="/logo.png" alt="" className="h-6 w-auto shrink-0 object-contain" />
        <span className="truncate border-l border-stone-200 pl-2.5 text-xs font-medium text-stone-600">管理画面</span>
      </Link>

      <nav className={`order-last col-span-2 grid grid-cols-5 gap-0.5 px-2 pb-2 ${horizontal ? "lg:order-none lg:col-span-1 lg:flex lg:justify-center lg:gap-1 lg:p-0" : "md:order-0 md:flex md:flex-col md:gap-1 md:px-3 md:py-4"}`} aria-label="管理メニュー">
        {sections.map(({ href, label, icon: Icon, paths }) => {
          const active = paths.some(path => matchesPath(pathname, path));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? (pathname === href ? "page" : "true") : undefined}
              className={`relative flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors min-[360px]:text-xs ${horizontal ? "lg:flex-row lg:gap-2 lg:px-3 lg:text-sm" : "md:flex-row md:justify-start md:gap-3 md:rounded-xl md:px-3 md:text-sm"} ${active ? "bg-orange-50 text-orange-800 ring-1 ring-orange-200 ring-inset" : "text-stone-700 hover:bg-stone-100"}`}
            >
              <Icon aria-hidden="true" className={`size-4 shrink-0 ${active ? "text-orange-800" : "text-stone-500"}`} />
              <span>{label}</span>
              {href === "/admin/orders" && pendingOrdersCount > 0 && (
                <>
                  <span className="sr-only">未対応 {pendingOrdersCount}件</span>
                  <span aria-hidden="true" className={`absolute top-1 right-1 size-1.5 rounded-full bg-orange-600 ${horizontal ? "lg:static lg:h-auto lg:w-auto lg:bg-orange-100 lg:px-2 lg:text-xs lg:text-orange-900 lg:tabular-nums" : "md:static md:ml-auto md:h-auto md:w-auto md:bg-orange-100 md:px-2 md:text-xs md:text-orange-900 md:tabular-nums"}`}>
                    <span className={horizontal ? "hidden lg:inline" : "hidden md:inline"}>{pendingOrdersCount}</span>
                  </span>
                </>
              )}
            </Link>
          );
        })}
      </nav>

      <div className={`flex items-center gap-1 pr-2 ${horizontal ? "" : "md:mt-auto md:flex-col md:items-stretch md:border-t md:border-stone-100 md:p-3"}`}>
        <Link href="/" target="_blank" rel="noopener noreferrer" aria-label="公開ページを新しいタブで表示" className={`flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-lg text-sm text-stone-600 hover:bg-stone-100 ${horizontal ? "" : "md:justify-start md:px-3"}`}>
          <ExternalLink aria-hidden="true" className="size-4" />
          <span className={horizontal ? "hidden" : "hidden md:inline"}>公開ページ</span>
        </Link>
        <button type="button" aria-label="ログアウト" onClick={() => void signOut({ callbackUrl: "/login" })} className={`flex min-h-11 min-w-11 items-center justify-center gap-3 rounded-lg text-sm text-stone-600 hover:bg-stone-100 ${horizontal ? "" : "md:justify-start md:px-3"}`}>
          <LogOut aria-hidden="true" className="size-4" />
          <span className={horizontal ? "hidden" : "hidden md:inline"}>ログアウト</span>
        </button>
      </div>
    </Container>
  );
}

export function AdminSectionNav() {
  const pathname = usePathname();
  const section = sections.find(({ paths }) => paths.some(path => matchesPath(pathname, path)));
  if (!section?.links || orderDetailPath.test(pathname)) return null;

  return (
    <nav aria-label={`${section.label}メニュー`} className="mb-5 flex flex-wrap gap-x-4 border-b border-stone-200 sm:gap-x-6">
      {section.links.map(({ href, label }) => {
        const active = matchesPath(pathname, href) || (href === "/admin/orders" && matchesPath(pathname, "/admin/business"));
        return (
          <Link key={href} href={href} aria-current={active ? (pathname === href ? "page" : "true") : undefined} className={`inline-flex min-h-11 items-center border-b-2 px-1 text-sm font-semibold ${active ? "border-orange-600 text-orange-800" : "border-transparent text-stone-600 hover:text-stone-950"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
