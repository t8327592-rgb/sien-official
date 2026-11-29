import Link from "next/link";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { SITE_ADMIN_GROUPS } from "@/lib/admin-site-navigation";

export default async function AdminSitePage() {
  await requireAdminPage();

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="text-2xl font-bold text-slate-900">サイト運営</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        {SITE_ADMIN_GROUPS.map(group => (
          <section key={group.label} className="rounded-xl border border-slate-200 bg-white px-4 py-2 sm:px-5">
            <h2 className="py-2.5 font-semibold text-slate-900">{group.label}</h2>
            <ul className="divide-y divide-slate-100 border-t border-slate-100">
              {group.links.map(({ href, label }) => (
                <li key={href}>
                  <Link href={href} className="-mx-2 flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-slate-700 hover:bg-orange-50 hover:text-orange-800">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
