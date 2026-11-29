import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

export function OrderDetailDisclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group/order-detail rounded-2xl border border-stone-200 bg-white shadow-xs">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-2xl px-4 py-2 text-sm font-semibold text-stone-900 hover:bg-stone-50 [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-stone-500 group-open/order-detail:rotate-180" />
      </summary>
      <div className="border-t border-stone-100">{children}</div>
    </details>
  );
}
