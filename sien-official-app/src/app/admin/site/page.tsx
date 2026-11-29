import Link from "next/link";
import { BadgeJapaneseYen, ChevronRight, ExternalLink, IdCard, Newspaper, Star } from "lucide-react";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { SITE_ADMIN_GROUPS } from "@/lib/admin-site-navigation";

const groupIcons = {
  "更新情報": Newspaper,
  "実績・レビュー": Star,
  "サービス・料金": BadgeJapaneseYen,
  "サイト情報": IdCard,
};

export default async function AdminSitePage() {
  await requireAdminPage();

  return (
    <div className="mx-auto max-w-6xl space-y-5 pb-8 sm:space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-stone-200 pb-4 sm:pb-5">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight text-stone-900 sm:text-4xl">サイト運営</h1>
        <Link href="/" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-stone-200 bg-white px-3 text-sm font-semibold text-stone-800 hover:border-orange-300 hover:text-orange-800">
          公開ページを見る <ExternalLink aria-hidden="true" className="size-4" />
        </Link>
      </header>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
        {SITE_ADMIN_GROUPS.map(group => {
          const Icon = groupIcons[group.label];
          return (
            <section key={group.label} className="min-w-0 rounded-2xl border border-stone-200 bg-white px-4 pb-1.5 shadow-xs sm:px-5">
              <h2 className="flex min-h-16 items-center gap-3 font-bold text-stone-900">
                <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-800"><Icon aria-hidden="true" className="size-[1.125rem]" /></span>
                {group.label}
              </h2>
              <ul className="divide-y divide-stone-100 border-t border-stone-100">
                {group.links.map(({ href, label }) => (
                  <li key={href}>
                    <Link href={href} className="group -mx-2 flex min-h-12 items-center justify-between gap-2 rounded-lg px-2 text-sm font-medium text-stone-700 hover:bg-orange-50 hover:text-orange-800">
                      {label}<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-stone-500 group-hover:text-orange-800" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
