import { readCutupDurations } from "@/lib/order-option-durations";

function optionColor(name: string) {
  if (/仮歌|ガイド|ハモリ|コーラス/.test(name)) return "border-violet-200 bg-violet-50 text-violet-900";
  if (/カットアップ|編集|調整|補正/.test(name)) return "border-amber-200 bg-amber-50 text-amber-950";
  if (/動画|エンコード|納品|書き出し/.test(name)) return "border-sky-200 bg-sky-50 text-sky-900";
  return "border-teal-200 bg-teal-50 text-teal-900";
}

export function OrderOptionList({ value, durations }: { value: string | null; durations?: unknown }) {
  const names = value?.split(/, |\r?\n/).map(option => option.trim().replace(/ \([^)]*(?:円|¥|￥|無料|要相談)[^)]*\)(?=\s*×|$)/, "")).filter(Boolean) ?? [];
  const cutups = readCutupDurations(durations);
  if (!names.length && !cutups.length) return <span className="text-stone-600">なし</span>;
  return <ul className="flex flex-wrap gap-1.5">
    {names.map((name, index) => {
      const duration = cutups.find(cutup => cutup.name === name || name.startsWith(cutup.name + " ×"));
      return <li key={`${index}-${name}`} className={"max-w-full rounded-md border px-2 py-0.5 text-[13px] font-medium leading-5 wrap-anywhere " + optionColor(name)}>
        {name}{duration && <strong className="ml-1.5 font-semibold">指定 {duration.seconds}秒</strong>}
      </li>;
    })}
    {cutups.filter(cutup => !names.some(name => name === cutup.name || name.startsWith(cutup.name + " ×"))).map(({ name, seconds }) => <li key={name} className={"max-w-full rounded-md border px-2 py-0.5 text-[13px] font-medium leading-5 wrap-anywhere " + optionColor(name)}>{name} 指定 {seconds}秒</li>)}
  </ul>;
}
