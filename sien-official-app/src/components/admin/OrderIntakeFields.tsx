"use client";

import { useRef, useState } from "react";
import { Edit2, Plus } from "lucide-react";
import { OrderAssetLink } from "@/components/admin/OrderAssetLink";
import { REFERENCE_FIDELITY_OPTIONS } from "@/lib/order-reference";

const fidelityColors: Record<string, string> = {
  "1": "border-teal-200 bg-teal-50 text-teal-900",
  "2": "border-sky-200 bg-sky-50 text-sky-900",
  "3": "border-violet-200 bg-violet-50 text-violet-900",
};

export function OrderReferenceFidelity({ value }: { value: string }) {
  return <span className={"inline-block max-w-full rounded-md border px-2 py-0.5 text-[13px] font-semibold leading-5 wrap-anywhere " + (fidelityColors[value] ?? fidelityColors["2"])}>
    {REFERENCE_FIDELITY_OPTIONS.find(option => option.value === value)?.label ?? value}
  </span>;
}

const textBlock = "rounded-lg border px-3 py-2.5 text-[15px] leading-7 wrap-anywhere whitespace-pre-wrap text-stone-900 sm:px-4";
export const intakeText = textBlock + " border-sky-100 bg-sky-50/40";

const noteButton = "inline-flex min-h-11 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-60 sm:min-h-9";

export function OrderIntakeNote({ value, version, context, onSave }: { value: string; version?: string; context: string; onSave: (value: string, version?: string) => Promise<void> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const openedVersion = useRef(version);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = context + "の追加聴取メモ";
  return <div className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <p className="text-[13px] font-semibold text-stone-700">追加聴取メモ</p>
      {draft === null && <button type="button" aria-label={name + (value ? "を編集" : "を追加")} className={noteButton + " text-teal-900 hover:bg-teal-50"} onClick={() => { openedVersion.current = version; setDraft(value); setError(""); }}>
        {value ? <Edit2 aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-4" />}{value ? "メモを編集" : "メモを追加"}
      </button>}
    </div>
    {draft === null ? value && <p className={textBlock + " border-teal-100 bg-teal-50/40"}>{value}</p> : <form aria-label={name + "の編集"} className="space-y-2" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      setBusy(true);
      setError("");
      try { await onSave(draft.trim(), openedVersion.current); setDraft(null); }
      catch (error) { setError(error instanceof Error ? error.message : "メモを保存できませんでした。"); }
      finally { setBusy(false); }
    }}>
      <textarea aria-label={name} autoFocus rows={5} maxLength={5000} value={draft} disabled={busy} placeholder="電話やDMなどで確認した内容" onChange={event => setDraft(event.target.value)} className="block w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base leading-7 focus-visible:outline-2 focus-visible:outline-teal-700" />
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy || draft.trim() === value} className={noteButton + " bg-teal-800 text-white hover:bg-teal-900"}>メモを保存</button>
        <button type="button" disabled={busy} onClick={() => setDraft(null)} className={noteButton + " text-stone-700 hover:bg-stone-100"}>取消</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </form>}
  </div>;
}

export function OrderIntakeLinks({ materials, reference, context }: { materials: string | null; reference: string | null; context?: string }) {
  return <div className="grid gap-2 sm:grid-cols-2">
    {[
      { label: "素材共有", url: materials, empty: "未提出" },
      { label: "参考曲", url: reference, empty: "記載なし" },
    ].map(({ label, url, empty }) => <div key={label} className="min-w-0 rounded-lg border border-stone-200 bg-stone-50/60 px-3 py-2.5">
      {url ? <OrderAssetLink label={label} url={url} context={context} /> : <>
        <p className="text-sm font-semibold leading-5 text-stone-900">{label}</p>
        <p className="mt-1 text-[13px] leading-5 text-stone-600">{empty}</p>
      </>}
    </div>)}
  </div>;
}
