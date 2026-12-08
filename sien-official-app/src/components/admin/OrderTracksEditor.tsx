"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { OrderTrack } from "@prisma/client";
import { OrderAssetLink } from "@/components/admin/OrderAssetLink";
import { OrderOptionList } from "@/components/admin/OrderOptionList";
import type { BrowserRecord } from "@/lib/admin-types";
import { patchAdminOrder } from "@/lib/admin-order-client";
import { REFERENCE_FIDELITY_OPTIONS } from "@/lib/order-reference";
import { TRACK_STATUS_LABELS } from "@/lib/order-tracks";
import { formatPublicDate } from "@/lib/public-format";
import { mixRequestSummary } from "@/lib/mix-intake-summary";
import { ChevronDown } from "lucide-react";

type Track = BrowserRecord<OrderTrack>;
const input = "min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white p-2.5 text-base";
const button = "inline-flex min-h-11 max-w-full items-center rounded-md border border-stone-300 bg-white px-2 py-2 text-[13px] font-semibold text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 disabled:opacity-50 min-[360px]:px-2.5 sm:min-h-9";
const progressColors: Record<string, string> = {
  PENDING: "bg-stone-100 text-stone-800", WORKING: "bg-blue-50 text-blue-800", COMPLETED: "bg-emerald-50 text-emerald-800",
};

function TrackRow({ track, serviceType, disabled, message, onSave }: { track: Track; serviceType: string; disabled: boolean; message?: string; onSave: (status: string, url: string) => Promise<void> }) {
  const [status, setStatus] = useState(track.status);
  const [url, setUrl] = useState(track.deliveryUrl ?? "");
  const details = track.details && typeof track.details === "object" && !Array.isArray(track.details) ? track.details : {};
  const context = track.position + "曲目";
  const original = serviceType === "ORIGINAL";
  const hasKey = serviceType === "MIX" || serviceType === "GUIDE";
  const showFidelity = details.referenceFidelity !== "1" || (track.position === 1 ? hasKey : !!track.referenceUrl);
  const fidelity = showFidelity && REFERENCE_FIDELITY_OPTIONS.find(option => option.value === details.referenceFidelity)?.label;
  const fields = [
    ["歌唱キー", hasKey && details.vocalKey],
    ["歌唱構成", serviceType === "MIX" && mixRequestSummary(details.mixRequest)],
    ["希望ジャンル", original && details.genre], ["作詞", original && details.lyricsStatus],
    ["仮歌", original && details.vocalGuideStatus], ["リファレンスの再現度", fidelity],
  ].filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1] !== "");
  const requested = typeof details.deadline === "string" && details.deadline ? details.deadline : "未指定";
  return <li id={`track-${track.position}`} className="scroll-mt-4 rounded-lg border border-stone-200 bg-white">
    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 rounded-t-lg border-b border-stone-200 bg-stone-50 px-3.5 py-3 sm:px-4">
      <div className="min-w-0 flex-[1_1_12rem]">
        <p className="text-xs font-semibold leading-5 text-stone-600">{context}</p>
        <h4 className="text-[17px] font-bold leading-snug wrap-anywhere text-stone-950">{track.songTitle || "曲名未設定"}</h4>
      </div>
      <div className="flex max-w-full flex-wrap items-center gap-1.5">
        <span className={"rounded-full px-2.5 py-1 text-xs font-semibold leading-4 " + (progressColors[track.status] || progressColors.PENDING)}>{TRACK_STATUS_LABELS[track.status as keyof typeof TRACK_STATUS_LABELS] || track.status}</span>
        {track.deliveredAt && <span className="text-xs text-stone-600">{formatPublicDate(track.deliveredAt)} 納品</span>}
      </div>
    </div>
    <div className="space-y-3 px-3.5 py-3 sm:px-4">
      <dl className="grid grid-cols-2 gap-x-3">
        <div className="min-w-0">
          <dt className="text-xs font-medium leading-5 text-stone-600">プラン</dt>
          <dd className="text-[15px] font-semibold leading-snug wrap-anywhere text-stone-950">{track.planName || "未設定"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium leading-5 text-stone-600">希望納期</dt>
          <dd className="text-[15px] font-semibold leading-snug wrap-anywhere text-stone-950">{requested}</dd>
        </div>
      </dl>
      <dl className="grid gap-x-4 gap-y-1 min-[520px]:grid-cols-2">
        {fields.map(([label, value]) => <div key={label} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm leading-6">
          <dt className="text-xs font-medium text-stone-600">{label}</dt>
          <dd className="min-w-0 font-medium wrap-anywhere whitespace-pre-wrap text-stone-900">{value}</dd>
        </div>)}
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm leading-6 min-[520px]:col-span-2">
          <dt className="text-xs font-medium text-stone-600">オプション</dt>
          <dd className="min-w-0"><OrderOptionList value={track.options} /></dd>
        </div>
      </dl>
      {details.mixReview === true && <p className="text-sm font-semibold text-orange-800">音源確認後に個別見積もり</p>}
      {typeof details.note === "string" && details.note && <div className="border-l-2 border-stone-200 pl-3">
        <h5 className="text-xs font-semibold leading-5 text-stone-600">この曲へのご要望</h5>
        <p className="text-sm leading-6 wrap-anywhere whitespace-pre-wrap text-stone-900">{details.note}</p>
      </div>}
      <div className="divide-y divide-stone-100 border-t border-stone-200">
        {track.materialsUrl ? <OrderAssetLink label="素材共有" url={track.materialsUrl} context={context} /> : <p className="py-2 text-sm text-stone-600">素材未提出</p>}
        {track.referenceUrl && <OrderAssetLink label="参考曲" url={track.referenceUrl} context={context} />}
        {track.deliveryUrl && <OrderAssetLink label="納品データ" url={track.deliveryUrl} context={context} />}
      </div>
    </div>
    <details className="group/edit border-t border-stone-200">
      <summary aria-label={context + "の進捗・納品URLを編集"} className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-b-lg px-3.5 text-[13px] font-semibold text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-orange-700 sm:min-h-9 sm:px-4 [&::-webkit-details-marker]:hidden">
        進捗・納品URLを編集<ChevronDown aria-hidden="true" className="size-4 shrink-0 text-stone-600 group-open/edit:rotate-180" />
      </summary>
      <div className="space-y-4 px-3.5 pb-3 sm:px-4">
        <form className="grid items-end gap-3 sm:grid-cols-[9rem_minmax(0,1fr)_auto]" onSubmit={event => { event.preventDefault(); void onSave(status, url); }}>
          <label className="min-w-0 space-y-1 text-sm font-semibold"><span>進捗</span><select aria-label={context + "の進捗"} className={input} value={status} onChange={event => setStatus(event.target.value)} disabled={disabled}>{Object.entries(TRACK_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="min-w-0 space-y-1 text-sm font-semibold"><span>納品URL（任意）</span><input aria-label={context + "の納品URL"} className={input} type="url" maxLength={2000} value={url} onChange={event => setUrl(event.target.value)} disabled={disabled} /></label>
          <button className={button + " sm:min-h-11"} disabled={disabled || (status === track.status && url === (track.deliveryUrl ?? ""))}>この曲を保存</button>
        </form>
      </div>
    </details>
    {message && <p role="status" className="border-t border-stone-100 px-3 py-2 text-sm font-semibold text-stone-800 sm:px-4">{message}</p>}
  </li>;
}

export function OrderTracksEditor({ orderId, orderStatus, serviceType, tracks, feedbackHref }: { orderId: string; orderStatus: string; serviceType: string; tracks: Track[]; feedbackHref: string }) {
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

  return <div id="track-editor-heading" className="min-w-0 scroll-mt-4 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <h2 id="production-heading" className="text-[17px] font-bold leading-6 text-stone-950">楽曲別の制作・納品</h2>
        <span className="text-xs font-medium tabular-nums text-stone-600">{tracks.length}曲</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Link href={feedbackHref} className={button}>フィードバック用メモ</Link>
        {!canceled && completed < tracks.length && <button type="button" className={button} aria-label="残りの曲をまとめて納品済みにする" disabled={busy || refreshing} onClick={() => {
          if (window.confirm("残り" + (tracks.length - completed) + "曲をまとめて納品済みにしますか？")) void save(() => patchAdminOrder(orderId, { status: "COMPLETED" }));
        }}>残りを一括納品</button>}
      </div>
    </div>
    {canceled && <p className="text-sm text-stone-700">キャンセルを解除すると曲ごとの進捗を更新できます。</p>}
    {notice && !notice.trackId && <p role="status" className="text-sm font-semibold text-stone-800">{notice.text}</p>}
    <ul className="space-y-3">{tracks.map(track => <TrackRow key={track.id + "-" + track.version} track={track} serviceType={serviceType} disabled={busy || refreshing || canceled} message={notice?.trackId === track.id ? notice.text : undefined} onSave={(status, deliveryUrl) => save(async () => {
      const response = await fetch("/api/admin/orders/" + encodeURIComponent(orderId) + "/tracks/" + encodeURIComponent(track.id), {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, deliveryUrl, version: track.version }), signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "保存できませんでした。");
    }, track.id)} />)}</ul>
  </div>;
}
