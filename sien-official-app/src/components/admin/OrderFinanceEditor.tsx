"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Plus } from "lucide-react";
import type { Order, PaymentRecord } from "@prisma/client";
import type { BrowserRecord } from "@/lib/admin-types";
import { activePayments, orderPaymentTotals } from "@/lib/order-accounting";
import { accountingParts } from "@/lib/admin-finance";
import { parseAdminMoney } from "@/lib/admin-order-client";
import { priceWithAdjustment, readRevenueAdjustment, type RevenueOption } from "@/lib/order-revenue";

type FinanceOrder = BrowserRecord<Order> & { payments: BrowserRecord<PaymentRecord>[] };
type PaymentDraft = { amount: string; paidAt: string; memo: string };
type ExceptionalPayment = PaymentDraft & { kind: string; fee: string; withholding: string };
const dateInput = (date: Date | string | null) => {
  if (!date) return "";
  const d = accountingParts(date);
  return d.year + "-" + String(d.month + 1).padStart(2, "0") + "-" + String(d.day).padStart(2, "0");
};
const yen = (n: number | null) => n === null ? "未設定" : n.toLocaleString("ja-JP") + "円";
const field = "block min-w-0 text-[13px] font-semibold leading-5 text-stone-800";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700";
const input = "mt-1 min-h-11 w-full min-w-0 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-base " + focus;
const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md bg-orange-700 px-3 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-50 " + focus;
const secondary = "inline-flex min-h-11 items-center rounded-md border border-stone-300 bg-white px-3 text-[13px] font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50 " + focus;
const summary = "flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded py-2 text-[13px] font-semibold text-stone-800 hover:text-stone-950 [&::-webkit-details-marker]:hidden " + focus;
const amountLabel = "text-xs font-medium leading-5 text-stone-600";
const amountValue = "text-lg font-bold leading-6 wrap-anywhere tabular-nums text-stone-950";
const emptyPayment = (today: string) => ({ amount: "", paidAt: today, memo: "" });
const exceptionPayment = (today: string): ExceptionalPayment => ({ ...emptyPayment(today), kind: "REFUND", fee: "0", withholding: "0" });

export function OrderFinanceEditor({ order, availableOptions, today, breakdown, rateEdits, estimates, onSaved }: {
  order: FinanceOrder;
  availableOptions: RevenueOption[];
  today: string;
  breakdown: ReactNode;
  rateEdits: ReactNode;
  estimates: ReactNode;
  onSaved: (order: FinanceOrder) => void;
}) {
  const router = useRouter();
  const savedAdjustment = readRevenueAdjustment(order.revenueAdjustment);
  const [extra, setExtra] = useState(() => savedAdjustment.extra.toString().replace(/^0$/, ""));
  const [optionIds, setOptionIds] = useState(() => savedAdjustment.options.map(option => option.id));
  const [confirmed, setConfirmed] = useState(order.confirmedPrice?.toString() ?? "");
  const [revenueAt, setRevenueAt] = useState(dateInput(order.revenueAt));
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [payment, setPayment] = useState<PaymentDraft | null>(null);
  const paymentButton = useRef<HTMLButtonElement>(null);
  const [exception, setException] = useState(() => exceptionPayment(today));
  const paymentRequests = useRef(new Map<string, string>());
  const [voidId, setVoidId] = useState("");
  const [reason, setReason] = useState("");
  const { cash, remaining, hasPayments } = orderPaymentTotals(order);
  const hasRefund = order.payments.some(record => record.kind === "REFUND" && !record.voidedAt);
  const sharedAmount = hasPayments && !hasRefund && remaining === 0 && order.confirmedPrice === cash;
  const receipts = activePayments(order).filter(record => record.kind === "RECEIPT");
  const latestReceipt = receipts.reduce<Date | string | null>((latest, record) => !latest || new Date(record.paidAt) > new Date(latest) ? record.paidAt : latest, null);
  const simpleConfirmation = !order.revenueAt && !order.autoTrackRevenue && !order.revenueOnHold;
  const options = [...new Map([...availableOptions, ...savedAdjustment.options].map(option => [option.id, option])).values()];
  const preview = { extra: Number(extra) || 0, options: options.filter(option => optionIds.includes(option.id)) };
  const adjustedPrice = priceWithAdjustment(order, preview);

  const reportError = (error: unknown) => setNotice({ text: error instanceof Error ? error.message : "保存できませんでした。", error: true });

  async function save(body: Record<string, unknown>) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/orders/" + encodeURIComponent(order.id) + "/finance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, version: order.financeVersion }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw Error(result.error || "保存できませんでした。");
      const updated: FinanceOrder = result.order;
      onSaved(updated);
      setConfirmed(updated.confirmedPrice?.toString() ?? "");
      setRevenueAt(dateInput(updated.revenueAt));
      setNotice({ text: "保存しました。" });
      router.refresh();
      return true;
    } catch (error) {
      reportError(error);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function registerPayment(draft: ExceptionalPayment) {
    const amount = parseAdminMoney(draft.amount);
    const fee = parseAdminMoney(draft.fee) ?? 0;
    const withholding = parseAdminMoney(draft.withholding) ?? 0;
    if (amount === null || amount + fee + withholding === 0) throw Error("入金・返金の金額を確認してください。");
    const body = { action: "payment", kind: draft.kind, amount, fee, withholding, paidAt: draft.paidAt, memo: draft.memo.trim() };
    const fingerprint = JSON.stringify(body);
    const requestKey = paymentRequests.current.get(fingerprint) ?? crypto.randomUUID();
    paymentRequests.current.set(fingerprint, requestKey);
    if (!(await save({ ...body, requestKey }))) return false;
    paymentRequests.current.delete(fingerprint);
    return true;
  }

  async function submitConfirmation(event: FormEvent<HTMLFormElement>, date: string | null) {
    event.preventDefault();
    try { await save({ action: "confirm", confirmedPrice: parseAdminMoney(confirmed), revenueAt: date }); }
    catch (error) { reportError(error); }
  }

  function startPayment() {
    const amount = !hasPayments ? order.confirmedPrice : remaining;
    setPayment({ ...emptyPayment(today), amount: amount !== null && (!hasPayments || amount > 0) ? String(amount) : "" });
    setNotice(null);
  }

  function closePayment() {
    setPayment(null);
    requestAnimationFrame(() => paymentButton.current?.focus({ preventScroll: true }));
  }

  const amountInput = <label className={field}>確定金額（税込・円）<input className={input} inputMode="numeric" value={confirmed} onChange={e => setConfirmed(e.target.value)} placeholder="未確定の場合は空欄" /></label>;

  const noticeMessage = notice && <p role={notice.error ? "alert" : "status"} className={"my-2 rounded-md px-2.5 py-2 text-sm " + (notice.error ? "bg-red-50 text-red-900" : "bg-emerald-50 text-emerald-900")}>{notice.text}</p>;

  return <div className="mt-2.5 min-w-0">
    <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
        <div className={sharedAmount ? "col-span-full" : "min-w-0"}>
          <dt className={amountLabel}>{sharedAmount ? "確定金額・入金額" : "確定金額"}</dt>
          <dd className={amountValue}>{yen(order.confirmedPrice)}</dd>
        </div>
        {!sharedAmount && <div className="min-w-0">
          <dt className={amountLabel}>入金額{hasRefund ? "（返金差引）" : ""}</dt>
          <dd className={amountValue}>{hasPayments ? yen(cash) : <span className="text-sm font-semibold text-stone-700">未入金</span>}</dd>
        </div>}
        <div className="col-span-full flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
          <dt className="text-stone-600">{receipts.length > 1 ? "最終入金日" : "入金日"}</dt>
          <dd className="font-semibold tabular-nums text-stone-900">{dateInput(latestReceipt).replaceAll("-", "/") || "未登録"}</dd>
        </div>
        {remaining !== null && (remaining < 0 || hasPayments && order.confirmedPrice !== null && remaining > 0 && remaining < order.confirmedPrice) &&
          <div className="col-span-full flex items-baseline justify-between gap-2 rounded bg-amber-100/80 px-2 py-1 text-[13px] text-amber-950">
            <dt>{remaining < 0 ? "超過額" : "残りの入金額"}</dt><dd className="font-bold tabular-nums">{yen(Math.abs(remaining))}</dd>
          </div>}
      </dl>
      {!payment && <button ref={paymentButton} type="button" disabled={busy} className={button + " mt-2.5 w-full"} onClick={startPayment}>
        <Plus aria-hidden="true" className="size-4 shrink-0" />入金を登録
      </button>}
    </div>

    {payment && <form aria-label="入金の登録" className="mt-2.5 space-y-2.5 rounded-lg border border-orange-200 bg-orange-50/70 p-3" onSubmit={async event => {
      event.preventDefault();
      try {
        if (await registerPayment({ ...payment, kind: "RECEIPT", fee: "0", withholding: "0" })) closePayment();
      } catch (error) { reportError(error); }
    }}>
      <h3 className="text-sm font-semibold text-stone-950">入金登録</h3>
      <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
        <label className={field}>入金額（円）<input autoFocus required className={input + " font-semibold tabular-nums"} inputMode="numeric" value={payment.amount} onChange={e => setPayment({ ...payment, amount: e.target.value })} /></label>
        <label className={field}>入金日<input required className={input} type="date" value={payment.paidAt} onChange={e => setPayment({ ...payment, paidAt: e.target.value })} /></label>
        <label className={field + " col-span-full"}>メモ（任意）<input className={input} maxLength={1000} value={payment.memo} onChange={e => setPayment({ ...payment, memo: e.target.value })} /></label>
      </fieldset>
      {noticeMessage}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className={button}>入金を登録</button>
        <button type="button" disabled={busy} onClick={() => { closePayment(); setNotice(null); }} className={secondary}>取消</button>
      </div>
    </form>}

    {!payment && noticeMessage}

    <section className="mt-3 border-t border-stone-200 pt-2.5" aria-labelledby="estimate-breakdown-heading">
      <h3 id="estimate-breakdown-heading" className="mb-1 text-[13px] font-semibold text-stone-800">見積内訳</h3>
      {breakdown}
      {estimates}
    </section>

    <details name="order-finance-tools" className="group/rates mt-2.5 border-t border-stone-200">
      <summary className={summary}>料金の詳細設定<ChevronDown className="size-4 shrink-0 text-stone-600 group-open/rates:rotate-180" aria-hidden="true" /></summary>
      <div className="space-y-3 pb-3">
        {rateEdits}
        {simpleConfirmation && <form className="space-y-2 border-t border-stone-100 pt-2.5" onSubmit={event => void submitConfirmation(event, null)}>
          <fieldset disabled={busy}>{amountInput}</fieldset>
          <button disabled={busy} className={secondary}>確定金額を保存</button>
        </form>}
        <form aria-label="計上時の追加料金を設定" className="space-y-2.5 border-t border-stone-200 pt-2.5" onSubmit={async event => {
          event.preventDefault();
          try { await save({ action: "adjust", optionIds, extra: parseAdminMoney(extra) ?? 0 }); }
          catch (error) { reportError(error); }
        }}>
          <h4 className="text-[13px] font-semibold text-stone-900">計上時の追加料金</h4>
          {options.length > 0 && <fieldset disabled={busy} className="space-y-1"><legend className="pb-1 text-sm font-semibold">追加オプション</legend>
            {options.map(option => <label key={option.id} className="flex items-center gap-2 py-1 text-sm">
              <input type="checkbox" checked={optionIds.includes(option.id)} onChange={e => setOptionIds(e.target.checked ? [...optionIds, option.id] : optionIds.filter(id => id !== option.id))} />
              <span className="min-w-0 flex-1 wrap-anywhere">{option.name}</span><span className="shrink-0">+{yen(option.amount)}</span>
            </label>)}
          </fieldset>}
          <label className={field}>追加額（円）<input className={input} disabled={busy} inputMode="numeric" value={extra} onChange={e => setExtra(e.target.value)} /></label>
          <p aria-live="polite" className="text-sm text-stone-600">反映後の合計 {yen(adjustedPrice)}</p>
          <button disabled={busy} className={secondary}>追加料金を保存</button>
        </form>
      </div>
    </details>
    <details name="order-finance-tools" className="group/history border-t border-stone-200">
      <summary className={summary}>
        <span>取引履歴・会計操作 {order.payments.length > 0 && <span className="ml-1 text-xs font-medium text-stone-600">{order.payments.length}件</span>}</span>
        <ChevronDown className="size-4 shrink-0 text-stone-600 group-open/history:rotate-180" aria-hidden="true" />
      </summary>
      {!order.payments.length && <p className="pb-2 text-sm text-stone-600">取引記録はありません。</p>}
      {order.payments.length > 0 && <ul className="space-y-2 pb-2">
        {order.payments.map(record => <li key={record.id} className={"rounded-md bg-stone-50 p-2 text-sm " + (record.voidedAt ? "text-stone-600" : "text-stone-900")}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span>{dateInput(record.paidAt).replaceAll("-", "/")} · {record.kind === "REFUND" ? "返金" : "入金"} <strong>{yen(record.amount)}</strong>{record.voidedAt && " · 取消済み"}</span>
            {!record.voidedAt && <button disabled={busy} type="button" className={"min-h-11 rounded text-xs text-red-800 underline sm:min-h-8 " + focus} onClick={() => { setVoidId(record.id); setReason(""); }}>誤登録を取り消す</button>}
          </div>
          {(record.fee > 0 || record.withholding > 0) && <p className="text-xs text-stone-600">手数料 {yen(record.fee)} ／ 源泉徴収 {yen(record.withholding)}</p>}
          {record.memo && <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{record.memo}</p>}
          {record.voidReason && <p className="mt-1 wrap-anywhere text-xs">取消理由 {record.voidReason}</p>}
          {voidId === record.id && <form className="mt-2 space-y-2" onSubmit={async event => {
            event.preventDefault();
            if (await save({ action: "void", paymentId: record.id, reason })) setVoidId("");
          }}>
            <label className={field}>取消理由<input required maxLength={500} className={input} value={reason} onChange={e => setReason(e.target.value)} /></label>
            <button disabled={busy} className={secondary}>取消を確定</button>
            <button disabled={busy} type="button" className="ml-3 underline" onClick={() => setVoidId("")}>戻る</button>
          </form>}
        </li>)}
      </ul>}
      <details className="group/exceptions rounded-md border border-stone-200 px-2.5">
        <summary className={summary}>
          <span>会計の例外処理{order.revenueOnHold && "（計上保留中）"}</span>
          <ChevronDown className="size-4 shrink-0 text-stone-600 group-open/exceptions:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-2.5 pb-2.5">
          <form className="space-y-2" onSubmit={event => void submitConfirmation(event, revenueAt || null)}>
            <fieldset disabled={busy || order.revenueOnHold} className="grid gap-2 disabled:opacity-50">
              {amountInput}
              <label className={field}>売上計上日<input className={input} type="date" value={revenueAt} onChange={e => setRevenueAt(e.target.value)} /></label>
              <div><button className={secondary}>確定金額・計上日を保存</button></div>
            </fieldset>
          </form>
          <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-amber-900 underline" onClick={() => {
            const prompt = order.revenueOnHold ? "保留を解除しますか？ 納品済みの案件は売上に反映される場合があります。" : "この案件の売上計上を保留しますか？";
            if (window.confirm(prompt)) void save({ action: "hold", revenueOnHold: !order.revenueOnHold });
          }}>{order.revenueOnHold ? "計上保留を解除" : "売上計上を保留"}</button>
          <div className="border-t border-stone-200 pt-2.5">
            <h4 className="mb-2 text-[13px] font-semibold text-stone-900">返金・手数料・源泉徴収の登録</h4>
            <form aria-label="返金・手数料・源泉徴収の登録" className="space-y-2" onSubmit={async event => {
              event.preventDefault();
              try { if (await registerPayment(exception)) setException(exceptionPayment(today)); }
              catch (error) { reportError(error); }
            }}>
              <fieldset disabled={busy} className="grid gap-2">
                <label className={field}>取引区分<select className={input} value={exception.kind} onChange={e => setException({ ...exception, kind: e.target.value, fee: "0", withholding: "0" })}><option value="RECEIPT">控除のある入金</option><option value="REFUND">返金</option></select></label>
                <label className={field}>取引日<input required className={input} type="date" value={exception.paidAt} onChange={e => setException({ ...exception, paidAt: e.target.value })} /></label>
                <label className={field}>取引額（円）<input required className={input} inputMode="numeric" value={exception.amount} onChange={e => setException({ ...exception, amount: e.target.value })} /></label>
                {exception.kind === "RECEIPT" && <>
                  <label className={field}>振込手数料（円）<input className={input} inputMode="numeric" value={exception.fee} onChange={e => setException({ ...exception, fee: e.target.value })} /></label>
                  <label className={field}>源泉徴収額（円）<input className={input} inputMode="numeric" value={exception.withholding} onChange={e => setException({ ...exception, withholding: e.target.value })} /></label>
                </>}
                <label className={field}>取引メモ（任意）<input className={input} maxLength={1000} value={exception.memo} onChange={e => setException({ ...exception, memo: e.target.value })} /></label>
              </fieldset>
              <button disabled={busy} className={secondary}>取引を登録</button>
            </form>
          </div>
          <button type="button" disabled={busy} className="min-h-11 text-sm font-semibold text-stone-700 underline" onClick={() => {
            if (window.confirm(order.isTest ? "通常の案件に戻しますか？集計対象になります。" : "テストデータにしますか？集計対象から外れます。")) void save({ action: "classify", isTest: !order.isTest });
          }}>{order.isTest ? "通常の案件に戻す" : "テストデータにする"}</button>
        </div>
      </details>
    </details>
  </div>;
}
