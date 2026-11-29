import { requireAdminPage } from "@/lib/admin-page-auth";
import { accountingDate, accountingParts } from "@/lib/admin-finance";
import { accountingSummary } from "@/lib/order-accounting";
import { prisma } from "@/lib/prisma";
import { ExpenseCreateForm } from "@/components/admin/finance/ExpenseCreateForm";
import { FinanceDashboardClient } from "@/components/admin/finance/FinanceDashboardClient";
import { RevenueSummaryClient } from "@/components/admin/RevenueSummaryClient";

export const dynamic = "force-dynamic";

export default async function AdminFinancePage() {
  await requireAdminPage();
  const [revenueOrders, expenses, siteSetting] = await Promise.all([
    prisma.order.findMany({ where: { isTest: false }, include: { payments: true }, orderBy: { createdAt: "desc" } }),
    prisma.expense.findMany({ orderBy: { date: "desc" } }),
    prisma.siteSetting.findUnique({ where: { id: "default" } }),
  ]);

  const { year, month } = accountingParts();
  const thisMonthStart = accountingDate(year, month);
  const summary = accountingSummary(revenueOrders, year);
  const recentMonths = summary.months.slice(Math.max(month - 5, 0), month + 1);
  if (recentMonths.length < 6) {
    recentMonths.unshift(...accountingSummary(revenueOrders, year - 1).months.slice(recentMonths.length - 6));
  }
  const revenueData = (basis: "cash" | "revenue") => ({
    thisMonthRevenue: summary.months[month][basis],
    thisYearRevenue: summary[basis],
    orderCount: summary.count,
    monthlyData: recentMonths.map(entry => ({ month: `${entry.month + 1}月`, revenue: entry[basis] })),
    maxMonthlyRevenue: Math.max(1, ...recentMonths.map(entry => entry[basis])),
  });

  return (
    <div className="space-y-8">
      <FinanceDashboardClient
        initialOrders={revenueOrders}
        initialExpenses={expenses}
        initialTargetSales={siteSetting?.targetMonthlySales || 0}
      >
        <details className="rounded-xl border border-slate-200 bg-white px-4">
          <summary className="cursor-pointer py-3 text-sm font-semibold text-slate-800">今月・今年の売上と入金</summary>
          <div className="pb-4">
            <RevenueSummaryClient
              thisMonthOrdersCount={revenueOrders.filter(order => order.createdAt >= thisMonthStart).length}
              confirmedData={revenueData("revenue")}
              paymentData={revenueData("cash")}
            />
          </div>
        </details>
      </FinanceDashboardClient>

      <ExpenseCreateForm />

    </div>
  );
}
