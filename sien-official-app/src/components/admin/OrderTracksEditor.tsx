"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { OrderTrack } from "@prisma/client";
import { OrderAssetLink } from "@/components/admin/OrderAssetLink";
import type { BrowserRecord } from "@/lib/admin-types";
import { patchAdminOrder } from "@/lib/admin-order-client";
import { REFERENCE_FIDELITY_OPTIONS } from "@/lib/order-reference";
import { TRACK_STATUS_LABELS } from "@/lib/order-tracks";
import { formatPublicDate, formatYen } from "@/lib/public-format";

type Track = BrowserRecord<OrderTrack>;
const input = "min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-2.5 text-base";
const button = "min-h-11 rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50";
const progressColors: Record<string, string> = {
  PENDING: "bg-stone-100 text-stone-800", WORKING: "bg-blue-50 text-blue-800", COMPLETED: "bg-emerald-50 text-emerald-800",
};

function TrackRow({ track, disabled, message, onSave }: { track: Track; disabled: boolean; message?: string; onSave: (status: string, url: string) => Promise<void> }) {
  const [status, setStatus] = useState(track.status);
  const [url, setUrl] = useState(track.deliveryUrl ?? "");
  const details = track.details && typeof track.details === "object" && !Array.isArray(track.details) ? track.details : {};
  const context = track.position + "曲目";
  const fidelity = track.referenceUrl && REFERENCE_FIDELITY_OPTIONS.find(option => option.value === details.referenceFidelity)?.label;
  const fields = [
    ["希望納期", details.deadline], ["歌唱キー", details.vocalKey], ["ジャンル", details.genre],
    ["作詞", details.lyricsStatus], ["仮歌", details.vocalGuideStatus === "不要" ? null : details.vocalGuideStatus], ["参考曲との近さ", fidelity],
    ["オプション", track.options], ["ご要望", details.note], ["素材URL", track.materialsUrl],
    ["参考曲URL", track.referenceUrl], ["納品URL", track.deliveryUrl],
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "");
  return <li className="rounded-lg border border-stone-200 bg-white">
    <div className="grid items-center gap-3 p-3 sm:p-4 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,2fr)]">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h3 className="min-w-0 font-bold wrap-anywhere text-stone-900">{track.position}. {track.songTitle}</h3>
          <span className={"rounded-md px-2 py-0.5 text-[13px] font-semibold " + (progressColors[track.status] || progressColors.PENDING)}>{TRACK_STATUS_LABELS[track.status as keyof typeof TRACK_STATUS_LABELS] || track.status}</span>
        </div>
        <p className="mt-1 text-sm wrap-anywhere text-stone-700">{track.planName} · {formatYen(track.price)}{track.deliveredAt && " · " + formatPublicDate(track.deliveredAt) + " 納品"}</p>
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        {track.materialsUrl ? <OrderAssetLink label="素材" url={track.materialsUrl} context={context} /> : <p className="text-sm font-medium text-stone-700">素材未提出</p>}
        {track.referenceUrl && <OrderAssetLink label="参考曲" url={track.referenceUrl} context={context} />}
        {track.deliveryUrl && <OrderAssetLink label="納品データ" url={track.deliveryUrl} context={context} />}
      </div>
    </div>
    <details className="border-t border-stone-100 px-3 sm:px-4">
      <summary className="min-h-11 w-fit cursor-pointer py-3 text-sm font-semibold text-orange-900">{context}の詳細・進捗を編集</summary>
      <div className="space-y-4 pb-4">
        {fields.length > 0 && <dl className="grid gap-3 sm:grid-cols-2">
          {fields.map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[13px] font-medium text-stone-600">{label}</dt><dd className="mt-1 text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-stone-900">{value}</dd></div>)}
        </dl>}
        <form className="grid items-end gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto]" onSubmit={event => { event.preventDefault(); void onSave(status, url); }}>
          <label className="min-w-0 space-y-1 text-sm font-semibold"><span>進捗</span><select aria-label={context + "の進捗"} className={input} value={status} onChange={event => setStatus(event.target.value)} disabled={disabled}>{Object.entries(TRACK_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="min-w-0 space-y-1 text-sm font-semibold"><span>納品URL（任意）</span><input aria-label={context + "の納品URL"} className={input} type="url" maxLength={2000} value={url} onChange={event => setUrl(event.target.value)} disabled={disabled} /></label>
          <button className={button} disabled={disabled || (status === track.status && url === (track.deliveryUrl ?? ""))}>この曲を保存</button>
        </form>
      </div>
    </details>
    {message && <p role="status" className="border-t border-stone-100 px-3 py-2 text-sm font-semibold text-stone-800 sm:px-4">{message}</p>}
  </li>;
}

export function OrderTracksEditor({ orderId, orderStatus, tracks }: { orderId: string; orderStatus: string; tracks: Track[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ trackId?: string; text: string } | null>(null);
  const [refreshing, startTransition] = useTransition();
  const saving = useRef(false);
  const completed = tracks.filter(track => track.status === "COMPLETED").length;
  const canceled = ["CANCELED", "CANCELLED"].includes(orderStatus);

  async function save(action: () => Promise<unknown>, trackId?: string) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setNotice(null);
    try { await action(); setNotice({ trackId, text: "保存しました。" }); startTransition(() => router.refresh()); }
    catch (error) { setNotice({ trackId, text: error instanceof Error ? error.message : "保存できませんでした。" }); }
    finally { saving.current = false; setBusy(false); }
  }

  return <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-4 sm:p-5" aria-labelledby="track-editor-heading">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 id="track-editor-heading" className="text-lg font-bold text-stone-900">楽曲一覧</h2><p className="mt-1 text-sm text-stone-700">納品済み {completed} / {tracks.length}曲</p></div>
      {!canceled && completed < tracks.length && <button className={button} disabled={busy || refreshing} onClick={() => {
        if (window.confirm("残り" + (tracks.length - completed) + "曲をまとめて納品済みにしますか？")) void save(() => patchAdminOrder(orderId, { status: "COMPLETED" }));
      }}>残りの曲をまとめて納品済みにする</button>}
    </div>
    <p className="text-sm text-stone-700">{canceled ? "キャンセルを解除すると曲ごとの進捗を更新できます。" : "全曲を納品済みにすると、依頼全体も納品済みになります。"}</p>
    {notice && !notice.trackId && <p role="status" className="text-sm font-semibold text-stone-800">{notice.text}</p>}
    <ul className="space-y-2.5">{tracks.map(track => <TrackRow key={track.id + "-" + track.version} track={track} disabled={busy || refreshing || canceled} message={notice?.trackId === track.id ? notice.text : undefined} onSave={(status, deliveryUrl) => save(async () => {
      const response = await fetch("/api/admin/orders/" + encodeURIComponent(orderId) + "/tracks/" + encodeURIComponent(track.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, deliveryUrl, version: track.version }), signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "保存できませんでした。");
    }, track.id)} />)}</ul>
  </section>;
}
