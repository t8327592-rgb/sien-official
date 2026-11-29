import { requireAdminPage } from "@/lib/admin-page-auth";
import { prisma } from "@/lib/prisma";
import { AdminSectionNav, AdminSidebar } from "@/components/admin/AdminSidebar";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPage();
  const pendingOrdersCount = await prisma.order.count({
    where: { status: "PENDING", isArchived: false, isTest: false },
  });

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f7f6f3] md:flex-row">
      <AdminSidebar pendingOrdersCount={pendingOrdersCount} />
      <div id="admin-content" className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto p-4 md:px-7 md:py-6 xl:px-9 xl:py-8">
        {process.env.QA_ISOLATED === "1" && <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">ローカルプレビュー：検証専用の環境です。本番の依頼・売上は変更されません。</p>}
        <AdminSectionNav />
        {children}
      </div>
    </div>
  );
}
