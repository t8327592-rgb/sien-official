export function OrderOptionList({ value }: { value: string | null }) {
  const names = value?.split(/, |\r?\n/).map(option => option.trim().replace(/ \([^)]*(?:円|¥|￥|無料|要相談)[^)]*\)(?=\s*×|$)/, "")).filter(Boolean) ?? [];
  if (!names.length) return <span className="text-stone-600">なし</span>;
  return <ul className="flex flex-wrap gap-1.5">
    {names.map((name, index) => <li key={`${index}-${name}`} className="max-w-full rounded-md border border-stone-200 bg-stone-50 px-2 py-0.5 text-[13px] font-medium leading-5 wrap-anywhere text-stone-800">{name}</li>)}
  </ul>;
}
