import type { ReactNode } from "react";

const alerts = {
  NOTE: { title: "補足", tone: "border-slate-200 border-s-slate-500 bg-slate-50 text-slate-700" },
  IMPORTANT: { title: "重要ポイント", tone: "border-orange-200 border-s-orange-600 bg-orange-50 text-orange-900" },
  TIP: { title: "ヒント", tone: "border-orange-200 border-s-orange-600 bg-orange-50 text-orange-900" },
  WARNING: { title: "注意", tone: "border-amber-200 border-s-amber-600 bg-amber-50 text-amber-950" },
  CAUTION: { title: "警告", tone: "border-rose-200 border-s-rose-600 bg-rose-50 text-rose-900" },
  SUCCESS: { title: "おすすめ", tone: "border-emerald-200 border-s-emerald-600 bg-emerald-50 text-emerald-900" },
};

export type AlertType = keyof typeof alerts;

export function InfoBox({ type, id, children }: { type: AlertType; id?: string; children: ReactNode }) {
  const { title, tone } = alerts[type];
  return (
    <aside id={id} className={`rounded-lg border border-s-3 px-3.5 py-2.5 text-sm ${tone}`}>
      <p className="mb-1 font-bold">{title}</p>
      <div className="space-y-2 text-slate-800">{children}</div>
    </aside>
  );
}
