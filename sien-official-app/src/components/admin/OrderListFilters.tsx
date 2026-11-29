import Link from "next/link";
import { ArrowUpDown, ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import type { OrderFilters } from "@/lib/admin-order-filters";
import { ORDER_STATUS_OPTIONS } from "@/lib/order-status";

type ScopeFilters = { customer: string; tests: string };
type Props = ScopeFilters & {
  filters: OrderFilters;
  archived: boolean;
  expanded: boolean;
  onToggle?: () => void;
  onSearch: (query: string) => void;
  onApply: (patch: Partial<OrderFilters>, scope?: Partial<ScopeFilters>) => void;
};

const selectClass = "min-h-11 w-full rounded-lg border border-stone-200 px-3 text-base text-stone-900 sm:text-sm";

export function OrderListFilters({ filters, customer, tests, archived, expanded, onToggle, onSearch, onApply }: Props) {
  const conditions = [
    {
      label: "サービス種別", name: "サービス種別で絞り込み", value: filters.service,
      options: [{ value: "ALL", label: "すべて" }, { value: "MIX", label: "MIX・マスタリング" }, { value: "ORIGINAL", label: "オリジナル楽曲制作" }],
      change: (service: string) => onApply({ service }),
    },
    {
      label: "依頼元", name: "個人・法人で絞り込み", value: customer,
      options: [{ value: "ALL", label: "個人・法人すべて" }, { value: "PERSONAL", label: "個人" }, { value: "BUSINESS", label: "法人" }],
      change: (customer: string) => onApply({}, { customer }),
    },
    {
      label: "ステータス", name: "ステータスで絞り込み", value: filters.status,
      options: [{ value: "ALL", label: "すべて" }, ...ORDER_STATUS_OPTIONS],
      change: (status: string) => onApply({ status }),
    },
    {
      label: "確定納期", name: "確定納期で絞り込み", value: filters.due,
      options: [{ value: "ALL", label: "すべて" }, { value: "today", label: "今日締切" }, { value: "overdue", label: "期限超過" }],
      change: (due: string) => onApply(due === "ALL" ? { due } : { due, status: "ALL", sort: "deadline" }),
    },
    {
      label: "テストデータ", name: "テストデータの表示", value: tests,
      options: [{ value: "hide", label: "通常のみ" }, { value: "only", label: "テストのみ" }, { value: "all", label: "テストを含む" }],
      change: (tests: string) => onApply({}, { tests }),
    },
  ];
  const applied = conditions.flatMap(({ name, value, options, change }) => {
    const defaultValue = options[0].value;
    const current = options.find(option => option.value === value);
    return current && value !== defaultValue ? [{ key: name, label: current.label, remove: () => change(defaultValue) }] : [];
  });
  if (filters.q) applied.unshift({ key: "検索", label: `検索「${filters.q}」`, remove: () => onApply({ q: "" }) });

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-3 shadow-xs" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) onApply({ q: filters.q });
    }}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
        <div className="relative col-span-2 min-w-0 sm:col-span-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-stone-500" />
          <input aria-label="依頼を検索"
            type="search"
            maxLength={254}
            placeholder="会社名、名前、曲名、メール"
            value={filters.q}
            onChange={event => onSearch(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter" && !event.nativeEvent.isComposing) onApply({ q: filters.q }); }}
            className="min-h-11 w-full rounded-lg border border-stone-200 bg-stone-50 pr-3 pl-9 text-base text-stone-900 placeholder:text-stone-500 focus:bg-white sm:text-sm"
          />
        </div>
        <div className="relative min-w-0 sm:w-40">
          <select aria-label="表示順序" value={filters.sort} onChange={event => onApply({ sort: event.target.value as OrderFilters["sort"] })} className={`${selectClass} appearance-none bg-stone-50 pr-8`}>
            <option value="desc">新しい順</option>
            <option value="asc">古い順</option>
            <option value="deadline">納期が近い順</option>
          </select>
          <ArrowUpDown aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-stone-500" />
        </div>
        <button type="button" aria-expanded={expanded} aria-controls="admin-order-advanced-filters" onClick={onToggle} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-stone-200 px-3 text-sm font-semibold whitespace-nowrap text-stone-800 hover:border-orange-300 hover:bg-orange-50 aria-expanded:border-orange-300 aria-expanded:bg-orange-50">
          <SlidersHorizontal aria-hidden="true" className="size-4" />絞り込み<ChevronDown aria-hidden="true" className={`size-3.5 ${expanded ? "rotate-180" : ""}`} />
        </button>
      </div>

      {applied.length > 0 && (
        <ul aria-label="適用中の条件" className="mt-2.5 flex flex-wrap gap-2">
          {applied.map(({ key, label, remove }) => (
            <li key={key} className="min-w-0 max-w-full">
              <button type="button" aria-label={`${label}を解除`} title={label} onClick={remove} className="flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3 text-sm font-medium text-orange-900 hover:border-orange-400 hover:bg-orange-100">
                <span className="truncate">{label}</span><X aria-hidden="true" className="size-3.5 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div id="admin-order-advanced-filters" hidden={!expanded} className="mt-3 border-t border-stone-100 pt-3">
        <div className="grid gap-2.5 min-[360px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {conditions.map(({ label, name, value, options, change }) => (
            <label key={name} className="grid min-w-0 gap-1 text-sm font-medium text-stone-700">{label}
              <select aria-label={name} value={value} onChange={event => change(event.target.value)} className={`${selectClass} bg-white`}>
                {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          ))}
        </div>
        <Link href={archived ? "/admin/orders?archive=1" : "/admin/orders"} className="mt-2 inline-flex min-h-9 items-center text-sm text-stone-700 underline underline-offset-4 hover:text-orange-800">絞り込みをすべて解除</Link>
      </div>
    </div>
  );
}
