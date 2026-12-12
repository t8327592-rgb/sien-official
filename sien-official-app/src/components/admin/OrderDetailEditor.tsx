"use client";

import { aiPolicyConsentStatus } from "@/lib/contract-terms";
import type { OrderTrack, PaymentRecord } from "@prisma/client";
import { ArrowLeft, ChevronDown, Copy, Edit2, FileText } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { toast } from "react-hot-toast";
import { copyOrderText } from "@/components/admin/OrderAssetLink";
import { OrderFinanceEditor } from "@/components/admin/OrderFinanceEditor";
import { intakeText, OrderIntakeLinks, OrderIntakeNote, OrderReferenceFidelity } from "@/components/admin/OrderIntakeFields";
import { OrderOptionList } from "@/components/admin/OrderOptionList";
import { OrderSaleNote } from "@/components/admin/OrderSaleNote";
import { OrderTracksEditor } from "@/components/admin/OrderTracksEditor";
import { parseAdminMoney, patchAdminOrder, syncAdminDeadline } from "@/lib/admin-order-client";
import { matchesOrderDue } from "@/lib/admin-order-filters";
import type { OrderSale } from "@/lib/admin-order-sales";
import type { BrowserRecord, OrderRecord } from "@/lib/admin-types";
import { ADMIN_PAYMENT_OPTIONS, normalizePaymentMethod } from "@/lib/order-payment";
import { orderQuoteBasis, type OrderQuoteBasis } from "@/lib/order-quote";
import { adjustmentAmount, readRevenueAdjustment, type RevenueOption } from "@/lib/order-revenue";
import { normalizeOrderStatus, ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS } from "@/lib/order-status";

type FinanceOrder = OrderRecord & { payments: BrowserRecord<PaymentRecord>[] };
type TextField = "companyName" | "songTitle" | "vocalKey" | "genre" | "lyricsStatus" | "vocalGuideStatus" | "options" | "message";
const quickLabels = {
  status: "進捗", formalDeadline: "正式納期", paymentMethod: "希望支払い方法",
  price: "見積額", basePrice: "基本料金", optionPrice: "オプション料金", discordId: "Discord ID",
};
type QuickField = keyof typeof quickLabels;
const services: Record<string, string> = {
  MIX: "MIX・マスタリング", ORIGINAL: "オリジナル楽曲制作", GUIDE: "ボーカルガイド作成（単独）", BUSINESS: "法人のお問い合わせ",
};
const statusColors: Record<string, string> = {
  PENDING: "bg-orange-100 text-orange-950", ESTIMATING: "bg-amber-100 text-amber-950",
  WAITING_PAYMENT: "bg-sky-100 text-sky-950", WORKING: "bg-blue-100 text-blue-950",
  COMPLETED: "bg-emerald-100 text-emerald-950", CANCELED: "bg-stone-200 text-stone-800",
};
const card = "min-w-0 rounded-xl border border-stone-200 bg-white p-3.5 sm:p-4";
const heading = "text-[17px] font-bold leading-6 text-stone-950";
const label = "text-xs font-medium leading-5 text-stone-600";
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700";
const button = "inline-flex min-h-11 max-w-full items-center justify-center gap-1.5 rounded-md border border-stone-300 bg-white px-2.5 text-[13px] font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60 sm:min-h-9 " + focus;
const primary = "inline-flex min-h-11 items-center justify-center rounded-md bg-orange-700 px-3 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-60 " + focus;
const input = "min-h-11 w-full min-w-0 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-base text-stone-900 focus-visible:outline-2 focus-visible:outline-orange-700";
const badge = "inline-block rounded-md px-2 py-1 text-[13px] font-bold wrap-anywhere";
const yen = (amount: number | null) => amount === null ? "未設定" : amount.toLocaleString("ja-JP") + "円";
const differenceLabel = (amount: number) => amount < 0 ? "減額 −" + yen(-amount) : "追加料金 ＋" + yen(amount);
const dateFormat = new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric" });
const date = (value: Date | string) => dateFormat.format(new Date(value));

function Field({ name, children, className = "" }: { name: string; children: ReactNode; className?: string }) {
  return <div className={"min-w-0 " + className}>
    <dt className={label}>{name}</dt>
    <dd className="min-w-0 text-[15px] font-medium leading-6 wrap-anywhere whitespace-pre-wrap text-stone-950">{children}</dd>
  </div>;
}

function AmountRow({ name, children }: { name: string; children: ReactNode }) {
  return <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 py-1">
    <dt className="text-[13px] leading-5 text-stone-600">{name}</dt>
    <dd className="min-w-0 text-right text-sm font-semibold leading-5 wrap-anywhere tabular-nums text-stone-900">{children}</dd>
  </div>;
}

function ContactRow({ name, children }: { name: string; children: ReactNode }) {
  return <div className="grid min-w-0 grid-cols-[minmax(4.25rem,auto)_minmax(0,1fr)] items-baseline gap-x-2.5 py-0.5">
    <dt className={label}>{name}</dt>
    <dd className="min-w-0 text-sm font-medium leading-5 wrap-anywhere text-stone-900">{children}</dd>
  </div>;
}

function CopyValue({ label, value }: { label: string; value: string }) {
  return <button type="button" aria-label={label + "をコピー"} title="コピー" className={"grid size-11 shrink-0 place-items-center rounded-md text-stone-600 hover:bg-stone-100 sm:size-8 " + focus} onClick={() => void copyOrderText(value)}>
    <Copy aria-hidden="true" className="size-4" />
  </button>;
}

export function OrderDetailEditor({ initialOrder, tracks, mixIntake, cutupDurations, sale, availableOptions, backHref, today, intakeQuoteBasis, consent, savedDiscount, businessBudget, businessRequestedDeadline, businessIntake, businessManagement }: {
  initialOrder: FinanceOrder;
  tracks: BrowserRecord<OrderTrack>[];
  mixIntake?: { summary: string; review: boolean };
  cutupDurations?: unknown;
  sale?: OrderSale;
  availableOptions: RevenueOption[];
  backHref: string;
  today: string;
  intakeQuoteBasis: OrderQuoteBasis | null;
  consent: { termsVersion: string | null; consentedAt: Date | string | null } | null;
  savedDiscount?: { amount: number; shared: boolean; estimateId: string };
  businessBudget?: string | null;
  businessRequestedDeadline?: string | null;
  businessIntake?: ReactNode;
  businessManagement?: ReactNode;
}) {
  const router = useRouter();
  const [savedOrder, setSavedOrder] = useState<OrderRecord | null>(null);
  const [paymentSnapshot, setPaymentSnapshot] = useState(initialOrder);
  const order = savedOrder && new Date(savedOrder.updatedAt).getTime() >= new Date(initialOrder.updatedAt).getTime() ? savedOrder : initialOrder;
  const payments = paymentSnapshot.financeVersion > initialOrder.financeVersion ? paymentSnapshot.payments : initialOrder.payments;
  const financeOrder = { ...order, payments };
  const [edit, setEdit] = useState<{ field: QuickField; value: string; error?: string } | null>(null);
  const [draft, setDraft] = useState<Partial<OrderRecord> | null>(null);
  const [draftError, setDraftError] = useState("");
  const [syncFailed, setSyncFailed] = useState(false);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);

  const consultation = order.planId === "無料相談";
  const business = order.customerType === "BUSINESS";
  const requestTitle = consultation ? "無料相談" : business ? "法人のお問い合わせ" : "曲名未設定";
  const original = order.serviceType === "ORIGINAL";
  const hasVocalKey = order.serviceType === "MIX" || order.serviceType === "GUIDE";
  const hasTracks = tracks.length > 0;
  const overdue = matchesOrderDue(order, "overdue", today);
  const dueToday = matchesOrderDue(order, "today", today);
  const requestedDeadline = order.requestedDeadline || businessRequestedDeadline;
  const legacyDeadline = order.deadline !== requestedDeadline ? order.deadline : null;
  const rawContact = order.contactMethod?.trim() || "";
  const contactMethod = rawContact.toUpperCase() === "EMAIL" ? "メール" : rawContact.toLowerCase() === "discord" ? "Discord" : rawContact;
  const prefersX = /^(?:X\b|Twitter\b)/i.test(contactMethod);
  const twitterId = order.twitterId?.trim();
  const discordId = order.discordId?.trim();
  const message = order.message || "";
  const fidelity = !hasTracks && !consultation && (hasVocalKey || order.referenceFidelity !== "1") ? order.referenceFidelity : null;
  const paymentMethod = order.paymentMethod ? normalizePaymentMethod(order.paymentMethod) : "";
  const paymentOptions = paymentMethod && !ADMIN_PAYMENT_OPTIONS.some(option => option.value === paymentMethod)
    ? [...ADMIN_PAYMENT_OPTIONS, { value: paymentMethod, label: paymentMethod + "（現在の値）" }]
    : ADMIN_PAYMENT_OPTIONS;
  const basis = intakeQuoteBasis ?? orderQuoteBasis(undefined, order);
  const quoteDifference = order.price !== null && basis ? order.price - basis.amount : 0;
  let draftDifference: number | null = null;
  if (edit?.field === "price" && basis) {
    try {
      const amount = parseAdminMoney(edit.value);
      if (amount !== null) draftDifference = amount - basis.amount;
    } catch { /* The save handler reports invalid input. */ }
  }
  const extraPrice = adjustmentAmount(readRevenueAdjustment(order.revenueAdjustment));
  const estimateUrl = "/admin/estimates/new?" + new URLSearchParams({ orders: order.id });
  const feedbackUrl = "/admin/orders/" + encodeURIComponent(order.id) + "/feedback";
  const showAssets = !hasTracks && (order.materialsUrl || order.referenceUrl || (!consultation && !business));
  const saveNotice = { id: "order-detail-save-" + order.id };

  async function syncDeadline(formalDeadline: string | null) {
    try {
      toast.success("正式納期を保存しました。" + await syncAdminDeadline(order.id, formalDeadline), saveNotice);
      setSyncFailed(false);
    } catch {
      setSyncFailed(true);
      toast.error("正式納期は保存されています。カレンダー同期を再試行してください。", saveNotice);
    }
  }

  function closeQuickEdit(field: QuickField) {
    setEdit(null);
    requestAnimationFrame(() => document.getElementById("edit-" + field)?.focus({ preventScroll: true }));
  }

  const saveEdit = async () => {
    if (!edit || saving.current) return;
    const { field, value } = edit;
    if (field === "status" && value === "COMPLETED" && hasTracks && order.status !== "COMPLETED" && !window.confirm("全" + tracks.length + "曲を納品済みにしますか？")) return;
    saving.current = true;
    setBusy(true);
    try {
      const parsed = field === "price" || field === "basePrice" || field === "optionPrice" ? parseAdminMoney(value) : value.trim() || null;
      const update = field === "price" ? { price: parsed, quoteBasis: basis?.amount ?? null, previousPrice: order.price } : { [field]: parsed };
      const updated = await patchAdminOrder(order.id, update);
      setSavedOrder(updated);
      router.refresh();
      closeQuickEdit(field);
      toast.success("保存しました", saveNotice);
      if (field === "formalDeadline") await syncDeadline(updated.formalDeadline);
    } catch (error) {
      setEdit({ field, value, error: error instanceof Error ? error.message : "保存に失敗しました" });
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || saving.current) return;
    if (!Object.keys(draft).length) { setDraft(null); return; }
    saving.current = true;
    setBusy(true);
    setDraftError("");
    try {
      setSavedOrder(await patchAdminOrder(order.id, draft));
      router.refresh();
      setDraft(null);
      toast.success("保存しました", saveNotice);
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "保存に失敗しました");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const quickEdit = (field: QuickField, display: ReactNode, type = "text", options?: readonly { value: string; label: string }[]) => {
    const name = quickLabels[field];
    const moneyAction = type === "money";
    if (edit?.field !== field) {
      return <button id={"edit-" + field} type="button" disabled={busy} aria-label={name + "を編集"} aria-describedby={moneyAction ? undefined : "value-" + field} className={moneyAction ? button : "group flex min-h-11 max-w-full items-center gap-1.5 rounded-md text-left hover:bg-orange-50 disabled:opacity-50 sm:min-h-8 " + focus} onClick={() => {
        const value = field === "status" ? normalizeOrderStatus(order.status) : field === "paymentMethod" ? paymentMethod : order[field];
        setEdit({ field, value: String(value ?? "") });
      }}>
        <Edit2 aria-hidden="true" className={"size-3.5 shrink-0 text-stone-600 group-hover:text-orange-800 " + (moneyAction ? "" : "order-last")} />
        <span id={"value-" + field} className="min-w-0 wrap-anywhere">{display}</span>
      </button>;
    }
    const controlProps = {
      "aria-label": name, disabled: busy, autoFocus: true, value: edit.value, className: input,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit({ field, value: event.target.value }),
    };
    return <form className={moneyAction && field !== "price" ? "w-full space-y-2 rounded-lg border border-orange-200 bg-orange-50/60 p-2.5" : "space-y-2"} onSubmit={event => { event.preventDefault(); void saveEdit(); }}
      onKeyDown={event => { if (event.key === "Escape" && !saving.current) closeQuickEdit(field); }}>
      {moneyAction && <p className="text-sm font-semibold text-stone-900">{name}（円）</p>}
      {options ? <select {...controlProps}>
        {field !== "status" && <option value="">未設定</option>}
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select> : <input type={type === "money" ? "text" : type} inputMode={type === "money" ? "numeric" : undefined} {...controlProps} />}
      {field === "price" && basis && <div className="text-[13px] leading-5 text-stone-700">
        <p>{basis.source === "receipt" ? "受付時の概算" : "登録済みの基本・オプション料金"} {yen(basis.amount)}</p>
        {draftDifference !== null && <p aria-live="polite" className="font-bold text-stone-950">{draftDifference === 0 ? "差額なし" : differenceLabel(draftDifference)}</p>}
      </div>}
      {(field === "basePrice" || field === "optionPrice") && <p className="text-xs text-stone-700">保存時に内訳の合計を見積額に反映します。</p>}
      <div className="flex flex-wrap gap-1.5">
        <button type="submit" className={primary} disabled={busy}>保存</button>
        <button type="button" className={button} disabled={busy} onClick={() => closeQuickEdit(field)}>取消</button>
      </div>
      {edit.error && <p role="alert" className="text-sm text-red-800">{edit.error}</p>}
    </form>;
  };

  const draftField = (field: TextField, name: string, multiline = false) => {
    if (!draft) return order[field] || "未設定";
    const props = {
      "aria-label": name, disabled: busy, className: input,
      value: draft[field] ?? order[field] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(current => ({ ...current, [field]: event.target.value })),
    };
    return multiline ? <textarea {...props} rows={field === "message" ? 8 : 2} /> : <input {...props} />;
  };

  const breakdown = <dl className="divide-y divide-stone-100">
    <AmountRow name="基本料金">{yen(order.basePrice)}</AmountRow>
    <AmountRow name="オプション料金">{yen(order.optionPrice)}</AmountRow>
    {extraPrice > 0 && <AmountRow name="計上時の追加料金">{yen(extraPrice)}</AmountRow>}
    {sale && <AmountRow name="割引（受付時）"><OrderSaleNote sale={sale} price={order.price} /></AmountRow>}
    {savedDiscount && <AmountRow name={savedDiscount.shared ? "割引（見積書全体）" : "割引（見積書）"}>
      <Link href={"/admin/estimates/" + encodeURIComponent(savedDiscount.estimateId)} className={"rounded text-orange-800 underline " + focus}>−{yen(savedDiscount.amount)}</Link>
    </AmountRow>}
    {basis?.source === "receipt" && order.price !== basis.amount && !consultation &&
      <AmountRow name={order.price === null ? "算出済みの概算" : "受付時の概算"}>{yen(basis.amount)}</AmountRow>}
  </dl>;

  const rateEdits = <div className="space-y-3">
    <div className="flex flex-wrap gap-1.5">
      {quickEdit("basePrice", "基本料金を編集", "money")}
      {quickEdit("optionPrice", "オプション料金を編集", "money")}
    </div>
    {hasTracks && <div>
      <h4 className="text-[13px] font-semibold text-stone-800">曲別の受付時概算</h4>
      <dl className="mt-1 divide-y divide-stone-100">{tracks.map(track => <div key={track.id} className="flex justify-between gap-2 py-1 text-[13px] leading-5">
        <dt className="min-w-0 wrap-anywhere"><a href={"#track-" + track.position} className={"rounded text-orange-800 underline underline-offset-2 " + focus}>{track.songTitle}</a></dt>
        <dd className="shrink-0 font-semibold tabular-nums text-stone-900">{track.price === null ? "要見積もり" : yen(track.price)}</dd>
      </div>)}</dl>
    </div>}
  </div>;

  return <div className="mx-auto max-w-[90rem] space-y-3 pb-10 sm:space-y-4">
    <Link href={backHref} className={"inline-flex min-h-11 items-center gap-2 rounded text-sm font-semibold text-stone-700 hover:text-orange-800 sm:min-h-9 " + focus}>
      <ArrowLeft aria-hidden="true" className="size-4" />依頼一覧へ戻る
    </Link>

    <header className="grid items-start gap-3 rounded-xl border border-stone-200 bg-white p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(13rem,auto)] sm:gap-5 sm:p-5">
      <div className="min-w-0">
        <h1 className="text-[25px] font-bold leading-tight wrap-anywhere text-stone-950 sm:text-[30px]">{order.songTitle || requestTitle}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 text-stone-600">
          <strong className="min-w-0 text-sm font-semibold wrap-anywhere text-stone-900">{order.companyName || order.clientName}</strong>
          <span>{services[order.serviceType] || order.serviceType}</span>
          <span className={"rounded-full border px-2 py-0.5 text-xs font-semibold " + (order.isRepeater ? "border-indigo-200 bg-indigo-50 text-indigo-600" : "border-emerald-200 bg-emerald-50 text-emerald-700")}>{order.isRepeater ? "リピーター" : "新規"}</span>
          <span>受付 <time className="tabular-nums" dateTime={new Date(order.createdAt).toISOString()}>{date(order.createdAt)}</time></span>
          {order.isTest && <span className="text-purple-900">テスト案件</span>}
          {order.isArchived && <span>アーカイブ</span>}
        </div>
        <a href="#client-heading" className={"mt-2 inline-flex min-h-9 items-center rounded text-[13px] font-semibold text-teal-900 underline underline-offset-4 lg:hidden " + focus}>クライアント連絡先へ</a>
      </div>
      <div className="min-w-0 rounded-lg border border-orange-100 bg-orange-50/50 px-3 py-2.5 sm:max-w-[22rem]">
        {edit?.field === "price" ? quickEdit("price", "金額を編集", "money") : <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-x-4">
          <div className="min-w-0">
            <p className={label}>見積額</p>
            <p className="text-[24px] font-bold leading-tight wrap-anywhere tabular-nums text-stone-950">{order.price === null && (mixIntake?.review || basis && !consultation) ? "要見積もり" : yen(order.price)}</p>
            {quoteDifference !== 0 && <p className={"mt-1 text-[13px] font-semibold tabular-nums " + (quoteDifference > 0 ? "text-teal-900" : "text-stone-700")}>{differenceLabel(quoteDifference)}</p>}
          </div>
          {quickEdit("price", "金額を編集", "money")}
        </div>}
      </div>
    </header>

    <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(20rem,0.58fr)]">
      <section className={card} aria-labelledby="request-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="request-heading" className={heading}>依頼内容</h2>
          {!draft && <button type="button" className={button} onClick={() => { setDraft({}); setDraftError(""); }}><Edit2 aria-hidden="true" className="size-3.5" />詳細情報を編集</button>}
        </div>
        {hasTracks && <h3 className="mt-3 text-sm font-bold text-stone-800">依頼全体</h3>}
        <form onSubmit={saveDraft} className="mt-3 space-y-3">
          {(!hasTracks || legacyDeadline || businessBudget || draft) && <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:gap-x-5">
            {!hasTracks && order.planId && !business && <Field name="プラン">{order.planId}</Field>}
            {!hasTracks && !consultation && <Field name="希望納期">{requestedDeadline || (legacyDeadline ? "記録なし" : "記載なし")}</Field>}
            {legacyDeadline && <Field name="登録済み納期（旧）">{legacyDeadline}</Field>}
            {mixIntake?.summary && <Field name="歌唱構成">{mixIntake.summary}</Field>}
            {!hasTracks && order.activityPurpose && !["歌ってみた投稿", "YouTubeオリジナル曲"].includes(order.activityPurpose) && <Field name="活動用途">{order.activityPurpose}</Field>}
            {businessBudget && <Field name="ご予算">{businessBudget}</Field>}
            {draft && business && <Field name="会社名">{draftField("companyName", "会社名")}</Field>}
            {draft && <Field name={hasTracks ? "依頼見出しの曲名" : "曲名"} className="col-span-full">{draftField("songTitle", "曲名")}</Field>}
            {!hasTracks && <>
              {hasVocalKey && !consultation && (order.vocalKey || draft) && <Field name="歌唱キー">{draftField("vocalKey", "歌唱キー")}</Field>}
              {original && (order.genre || draft) && <Field name="希望ジャンル" className="col-span-full">{draftField("genre", "希望ジャンル", true)}</Field>}
              {original && (order.lyricsStatus || draft) && <Field name="作詞">{draftField("lyricsStatus", "作詞")}</Field>}
              {original && (order.vocalGuideStatus || draft) && <Field name="仮歌">{draftField("vocalGuideStatus", "仮歌")}</Field>}
              {!consultation && !business && <Field name="オプション" className="col-span-full">{draft ? draftField("options", "オプション", true) : <OrderOptionList value={order.options} durations={cutupDurations} />}</Field>}
              {fidelity && <Field name="リファレンスの再現度" className="col-span-full"><OrderReferenceFidelity value={fidelity} /></Field>}
            </>}
          </dl>}
          {mixIntake?.review && <p className="text-sm font-semibold text-orange-800">音源確認後に個別見積もり</p>}
          <div className="space-y-1.5 border-t border-stone-200 pt-3">
            <h3 className="text-[13px] font-semibold leading-5 text-stone-700">{hasTracks ? "ご要望（全曲共通）" : "ご要望・自由記載"}</h3>
            {draft ? draftField("message", "ご要望・自由記載", true) : message ? <p className={intakeText}>{message}</p> : <p className="text-sm text-stone-600">記載なし</p>}
          </div>
          {draft && <div className="flex flex-wrap gap-2">
            <button type="submit" className={primary} disabled={busy}>詳細情報を保存</button>
            <button type="button" className={button} disabled={busy} onClick={() => setDraft(null)}>取消</button>
            {draftError && <p role="alert" className="basis-full text-sm text-red-800">{draftError}</p>}
          </div>}
        </form>
        {showAssets && <div className="mt-3 border-t border-stone-200 pt-3">
          <OrderIntakeLinks materials={order.materialsUrl} reference={order.referenceUrl} />
        </div>}
        <div className="mt-3 border-t border-stone-200 pt-2"><OrderIntakeNote value={order.intakeNotes ?? ""} version={new Date(order.updatedAt).toISOString()} context="依頼全体" onSave={async (intakeNotes, intakeNotesVersion) => {
          setSavedOrder(await patchAdminOrder(order.id, { intakeNotes, intakeNotesVersion }));
          router.refresh();
          toast.success("メモを保存しました", saveNotice);
        }} /></div>
        {hasTracks && <div className="mt-4 border-t border-stone-200 pt-4"><OrderTracksEditor orderId={order.id} orderStatus={order.status} serviceType={order.serviceType} tracks={tracks} /></div>}
        {businessIntake}
      </section>

      <div className="min-w-0 space-y-3 sm:space-y-4">
        <section className={card} aria-labelledby="client-heading">
          <h2 id="client-heading" className={heading + " scroll-mt-4"}>クライアント・連絡先</h2>
          <dl className="mt-2">
            <ContactRow name={business ? "担当者" : "活動名・名前"}>{order.clientName || "未入力"}</ContactRow>
          </dl>
          <dl className="mt-2 grid grid-cols-2 items-start gap-2 rounded-lg border border-orange-100 bg-orange-50/70 px-2.5 py-1.5">
            <Field name="希望連絡手段"><span className="flex min-h-11 items-center font-semibold text-stone-950 sm:min-h-8">{contactMethod || "未指定"}</span></Field>
            <Field name="希望支払い方法">{quickEdit("paymentMethod", <strong className="font-semibold">{paymentMethod || "未設定"}</strong>, "text", paymentOptions)}</Field>
          </dl>
          <dl className="mt-1 min-w-0 divide-y divide-stone-100">
            <ContactRow name="メール">{order.clientEmail ? <span className="flex min-w-0 items-center justify-between gap-1">
              <a href={"mailto:" + encodeURIComponent(order.clientEmail).replace("%40", "@")} className={"inline-flex min-h-11 min-w-0 items-center rounded text-stone-900 underline decoration-stone-400 underline-offset-2 hover:text-orange-900 sm:min-h-8 " + focus}>{order.clientEmail}</a>
              <CopyValue label="メールアドレス" value={order.clientEmail} />
            </span> : <span className="block py-2 text-stone-600">未入力</span>}</ContactRow>
            {(twitterId || prefersX) && <ContactRow name="X ID">{twitterId ? <span className="flex min-w-0 items-center justify-between gap-1">
              <a href={"https://x.com/" + encodeURIComponent(twitterId.replace(/^@/, ""))} target="_blank" rel="noreferrer" className={"inline-flex min-h-11 min-w-0 items-center rounded text-stone-900 underline decoration-stone-400 underline-offset-2 hover:text-orange-900 sm:min-h-8 " + focus}>{twitterId}</a>
              <CopyValue label="X ID" value={twitterId} />
            </span> : <span className="block py-2 text-stone-600">未入力</span>}</ContactRow>}
            {(discordId || contactMethod === "Discord") && <ContactRow name="Discord ID"><div className="flex min-w-0 items-center justify-between gap-1">
              {quickEdit("discordId", discordId || "未入力")}
              {discordId && <CopyValue label="Discord ID" value={discordId} />}
            </div></ContactRow>}
          </dl>
          <details className="group/consent border-t border-stone-200">
            <summary className={"flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded text-[13px] font-semibold text-stone-700 hover:text-stone-950 sm:min-h-9 [&::-webkit-details-marker]:hidden " + focus}>
              <span>受付時の同意 · AI利用方針は{aiPolicyConsentStatus(consent)}</span> <ChevronDown aria-hidden="true" className="size-4 text-stone-600 group-open/consent:rotate-180" />
            </summary>
            <dl className="grid grid-cols-2 gap-2">
              {!consent?.termsVersion && !consent?.consentedAt && <div className="col-span-2 text-sm">規約版・同意日時の記録はありません。</div>}
              {consent?.termsVersion && <Field name="規約版">{consent.termsVersion}</Field>}
              {consent?.consentedAt && <Field name="同意日時">{new Date(consent.consentedAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</Field>}
            </dl>
          </details>
        </section>

        <section className={card + " scroll-mt-4"} aria-labelledby="finance-heading">
          <h2 id="finance-heading" className={heading + " scroll-mt-4"}>見積・入金</h2>
          <OrderFinanceEditor key={JSON.stringify([order.id, order.options, order.serviceType])} order={financeOrder} availableOptions={availableOptions} today={today}
            breakdown={breakdown} rateEdits={rateEdits} estimates={<div className="mt-2 flex flex-wrap items-center gap-2">
              <Link href={estimateUrl} className={button}><FileText aria-hidden="true" className="size-3.5 shrink-0" />見積書を作成</Link>
              <Link href={"/admin/estimates?" + new URLSearchParams({ order: order.id })} className={button}>保存済み見積書</Link>
            </div>}
            onSaved={updated => { setSavedOrder(updated); setPaymentSnapshot(updated); }} />
        </section>
        {businessManagement}
        <details className={card + " group/settings"}>
          <summary className={"flex min-h-8 cursor-pointer list-none items-center justify-between gap-2 rounded text-sm font-semibold text-stone-800 [&::-webkit-details-marker]:hidden " + focus}>
            案件設定 <ChevronDown aria-hidden="true" className="size-4 text-stone-600 group-open/settings:rotate-180" />
          </summary>
          <dl className="mt-2 grid grid-cols-2 gap-2">
            <Field name="進捗">{quickEdit("status", <span className={badge + " " + (statusColors[normalizeOrderStatus(order.status)] || statusColors.CANCELED)}>{ORDER_STATUS_LABELS[order.status] || order.status}</span>, "text", ORDER_STATUS_OPTIONS)}</Field>
            <Field name="正式納期">{quickEdit("formalDeadline", <strong className="font-semibold tabular-nums">{order.formalDeadline?.replaceAll("-", "/") || "未設定"}</strong>, "date")}
              {(overdue || dueToday) && <span className="block text-xs font-bold text-red-800">{overdue ? "納期超過" : "本日が納期"}</span>}
            </Field>
            {order.deliveredAt && <Field name="納品日">{date(order.deliveredAt)}</Field>}
          </dl>
          {syncFailed && <button type="button" disabled={busy} className="min-h-11 text-xs font-semibold text-red-800 underline" onClick={async () => {
            if (saving.current) return;
            saving.current = true;
            setBusy(true);
            try { await syncDeadline(order.formalDeadline); }
            finally { saving.current = false; setBusy(false); }
          }}>カレンダー同期を再試行</button>}
          <Link href={feedbackUrl} className={button + " mt-2"}>フィードバック用メモ</Link>
        </details>
      </div>
    </div>
  </div>;
}
