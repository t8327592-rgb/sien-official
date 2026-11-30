"use client";

import { Tabs } from "@base-ui/react/tabs";
import type { OrderTrack, PaymentRecord } from "@prisma/client";
import { ArrowLeft, ArrowRight, Copy, Edit2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { toast } from "react-hot-toast";
import { copyOrderText, OrderAssetLink } from "@/components/admin/OrderAssetLink";
import { OrderFinanceEditor } from "@/components/admin/OrderFinanceEditor";
import { OrderSaleNote } from "@/components/admin/OrderSaleNote";
import { OrderTracksEditor } from "@/components/admin/OrderTracksEditor";
import { parseAdminMoney, patchAdminOrder, syncAdminDeadline } from "@/lib/admin-order-client";
import { confirmedDeadline, matchesOrderDue } from "@/lib/admin-order-filters";
import type { OrderSale } from "@/lib/admin-order-sales";
import type { BrowserRecord, OrderRecord } from "@/lib/admin-types";
import { orderPaymentTotals } from "@/lib/order-accounting";
import { ADMIN_PAYMENT_OPTIONS, normalizePaymentMethod } from "@/lib/order-payment";
import { REFERENCE_FIDELITY_OPTIONS } from "@/lib/order-reference";
import type { RevenueOption } from "@/lib/order-revenue";
import { normalizeOrderStatus, ORDER_STATUS_LABELS, ORDER_STATUS_OPTIONS } from "@/lib/order-status";

type FinanceOrder = OrderRecord & { payments: BrowserRecord<PaymentRecord>[] };
type TextField = "companyName" | "songTitle" | "vocalKey" | "genre" | "lyricsStatus" | "vocalGuideStatus" | "options" | "message";
const quickLabels = {
  status: "ステータス", deadline: "納期", paymentMethod: "お支払い方法",
  basePrice: "基本料金", optionPrice: "オプション料金", discordId: "Discord ID",
};
type QuickField = keyof typeof quickLabels;
const sections = [["overview", "概要"], ["production", "制作・納品"], ["intake", "連絡・受付"], ["finance", "見積・入金"]] as const;
const services: Record<string, string> = {
  MIX: "MIX・マスタリング", ORIGINAL: "オリジナル楽曲制作", GUIDE: "ボーカルガイド作成", BUSINESS: "法人のお問い合わせ",
};
const statusColors: Record<string, string> = {
  PENDING: "border-orange-200 bg-orange-50 text-orange-900", ESTIMATING: "border-amber-200 bg-amber-50 text-amber-900",
  WAITING_PAYMENT: "border-sky-200 bg-sky-50 text-sky-900", WORKING: "border-blue-200 bg-blue-50 text-blue-900",
  COMPLETED: "border-green-200 bg-green-50 text-green-900", CANCELED: "border-stone-200 bg-stone-100 text-stone-800",
};
const card = "min-w-0 rounded-xl border border-stone-200 bg-white p-4 sm:p-5";
const heading = "text-base font-bold text-stone-900 sm:text-lg";
const label = "text-[13px] font-medium text-stone-600";
const button = "inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-lg border border-stone-200 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-60";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-orange-700 px-4 text-sm font-semibold text-white hover:bg-orange-800 disabled:opacity-60";
const input = "min-h-11 w-full min-w-0 rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base text-stone-900 focus-visible:outline-2 focus-visible:outline-orange-700";
const yen = (amount: number | null) => amount === null ? "未設定" : amount.toLocaleString("ja-JP") + "円";
const dateTime = (date: Date | string) => new Date(date).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });

function Field({ name, children }: { name: string; children: ReactNode }) {
  return <div className="min-w-0">
    <dt className={label}>{name}</dt>
    <dd className="mt-1 min-w-0 wrap-anywhere text-sm text-stone-900">{children}</dd>
  </div>;
}

export function OrderDetailEditor({ initialOrder, tracks, sale, availableOptions, backHref, today, businessBudget, businessIntake, businessManagement }: {
  initialOrder: FinanceOrder;
  tracks: BrowserRecord<OrderTrack>[];
  sale?: OrderSale;
  availableOptions: RevenueOption[];
  backHref: string;
  today: string;
  businessBudget?: string | null;
  businessIntake?: ReactNode;
  businessManagement?: ReactNode;
}) {
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [savedOrder, setSavedOrder] = useState<OrderRecord>(initialOrder);
  const [paymentSnapshot, setPaymentSnapshot] = useState(initialOrder);
  const order = new Date(savedOrder.updatedAt).getTime() > new Date(initialOrder.updatedAt).getTime() ? savedOrder : initialOrder;
  const payments = paymentSnapshot.financeVersion > initialOrder.financeVersion ? paymentSnapshot.payments : initialOrder.payments;
  const financeOrder = { ...order, payments };
  const [edit, setEdit] = useState<{ field: QuickField; value: string; error?: string } | null>(null);
  const [draft, setDraft] = useState<Partial<OrderRecord> | null>(null);
  const [draftError, setDraftError] = useState("");
  const [showMessage, setShowMessage] = useState(false);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const tabList = useRef<HTMLDivElement>(null);

  const consultation = order.planId === "無料相談";
  const business = order.customerType === "BUSINESS";
  const requestTitle = consultation ? "無料相談" : business ? "法人のお問い合わせ" : "曲名未設定";
  const original = order.serviceType === "ORIGINAL";
  const hasVocalKey = order.serviceType === "MIX" || order.serviceType === "GUIDE";
  const hasTracks = tracks.length > 0;
  const showAssets = hasTracks || order.songTitle || order.materialsUrl || order.referenceUrl || (!business && !consultation);
  const completed = tracks.filter(track => track.status === "COMPLETED").length;
  const deliveryDate = confirmedDeadline(order.deadline);
  const overdue = matchesOrderDue(order, "overdue", today);
  const dueToday = matchesOrderDue(order, "today", today);
  const { cash, remaining, hasPayments } = orderPaymentTotals(financeOrder);
  const paymentSummary = remaining === null
    ? (hasPayments ? "実入金 " + yen(cash) : "入金記録なし")
    : remaining > 0 ? "未収 " + yen(remaining)
    : remaining < 0 ? "超過 " + yen(-remaining) : "精算済み";
  const contactMethod = order.contactMethod === "EMAIL" ? "メール" : order.contactMethod;
  const message = order.message || "";
  const messagePreview = message.split("\n").slice(0, 5).join("\n").slice(0, 240);
  const paymentMethod = order.paymentMethod ? normalizePaymentMethod(order.paymentMethod) : "";
  const paymentOptions = paymentMethod && !ADMIN_PAYMENT_OPTIONS.some(option => option.value === paymentMethod)
    ? [...ADMIN_PAYMENT_OPTIONS, { value: paymentMethod, label: paymentMethod + "（現在の値）" }]
    : ADMIN_PAYMENT_OPTIONS;
  const estimateUrl = "/admin/estimates/new?" + new URLSearchParams({ orders: order.id });

  const openTab = (value: string) => {
    setTab(value);
    requestAnimationFrame(() => {
      const selected = tabList.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!selected) return;
      selected.focus({ preventScroll: true });
      selected.scrollIntoView({ block: window.innerHeight - selected.getBoundingClientRect().bottom < 320 ? "start" : "nearest", inline: "nearest" });
    });
  };

  const saveEdit = async () => {
    if (!edit || saving.current) return;
    const { field, value } = edit;
    if (field === "status" && value === "COMPLETED" && hasTracks && order.status !== "COMPLETED" && !window.confirm("全" + tracks.length + "曲を納品済みにしますか？")) return;
    saving.current = true;
    setBusy(true);
    try {
      const parsed = field === "basePrice" || field === "optionPrice" ? parseAdminMoney(value) : value.trim() || null;
      setSavedOrder(await patchAdminOrder(order.id, { [field]: parsed }));
      router.refresh();
      setEdit(null);
      toast.success("保存しました");
      if (field === "deadline" && typeof parsed === "string") {
        try { toast.success(await syncAdminDeadline(order.id, parsed)); }
        catch (error) { toast.error(error instanceof Error ? error.message : "納期は保存しましたが、カレンダー同期に失敗しました"); }
      }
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
    saving.current = true;
    setBusy(true);
    setDraftError("");
    try {
      setSavedOrder(await patchAdminOrder(order.id, draft));
      router.refresh();
      setDraft(null);
      toast.success("保存しました");
    } catch (error) {
      setDraftError(error instanceof Error ? error.message : "保存に失敗しました");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };

  const quickEdit = (field: QuickField, display: ReactNode, type = "text", options?: readonly { value: string; label: string }[]) => {
    const name = quickLabels[field];
    if (edit?.field !== field) {
      return <button type="button" disabled={busy} aria-label={name + "を編集"} aria-describedby={"value-" + field} className="group flex min-h-11 w-full items-center justify-between gap-2 rounded-md text-left hover:bg-orange-50" onClick={() => {
        const value = field === "status" ? normalizeOrderStatus(order.status) : field === "paymentMethod" ? paymentMethod : field === "deadline" ? confirmedDeadline(order.deadline) : order[field];
        setEdit({ field, value: String(value ?? "") });
      }}>
        <span id={"value-" + field} className="min-w-0 wrap-anywhere">{display}</span>
        <Edit2 aria-hidden="true" className="size-3.5 shrink-0 text-stone-600 group-hover:text-orange-800" />
      </button>;
    }
    const controlProps = {
      "aria-label": name, disabled: busy, autoFocus: true, value: edit.value, className: input,
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEdit({ field, value: event.target.value }),
    };
    return <form className="space-y-2" onSubmit={event => { event.preventDefault(); void saveEdit(); }}
      onKeyDown={event => { if (event.key === "Escape" && !saving.current) setEdit(null); }}>
      {options ? <select {...controlProps}>
        {field !== "status" && <option value="">未設定</option>}
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select> : <input type={type} {...controlProps} />}
      <div className="flex flex-wrap gap-1.5">
        <button type="submit" className={primary} disabled={busy}>保存</button>
        <button type="button" className={button} disabled={busy} onClick={() => setEdit(null)}>取消</button>
      </div>
      {edit.error && <p role="alert" className="text-sm text-red-800">{edit.error}</p>}
    </form>;
  };

  const draftField = (field: TextField, name: string, multiline = false) => {
    const props = {
      "aria-label": name, disabled: busy, className: input,
      value: draft?.[field] ?? order[field] ?? "",
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(current => ({ ...current, [field]: event.target.value })),
    };
    if (!draft) return order[field] || "未設定";
    return multiline ? <textarea {...props} rows={field === "message" ? 6 : 2} /> : <input {...props} />;
  };

  return <div className="mx-auto max-w-[72rem] space-y-3 pb-10 sm:space-y-4">
    <Link href={backHref} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-stone-700 hover:text-orange-800">
      <ArrowLeft aria-hidden="true" className="size-4" />依頼一覧へ戻る
    </Link>

    <header className={card}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[22px] leading-tight font-bold wrap-anywhere text-stone-900 sm:text-2xl">{order.songTitle || requestTitle}{hasTracks && <span className="ml-2 inline-block text-sm text-orange-800">全{tracks.length}曲</span>}</h1>
          <p className="mt-1.5 text-sm wrap-anywhere text-stone-700">{order.companyName || order.clientName} <span aria-hidden="true">·</span> {services[order.serviceType] || order.serviceType}</p>
        </div>
        {order.status === "ESTIMATING" ? <Link href={estimateUrl} className={primary}>見積書を作成</Link>
          : order.status === "WAITING_PAYMENT" ? <button type="button" className={primary} onClick={() => openTab("finance")}>入金を確認<ArrowRight aria-hidden="true" className="size-4" /></button>
          : order.status === "WORKING" ? <button type="button" className={primary} onClick={() => openTab("production")}>制作・納品を開く<ArrowRight aria-hidden="true" className="size-4" /></button>
          : order.status === "PENDING" && <button type="button" className={primary} onClick={() => openTab("intake")}>連絡先を確認<ArrowRight aria-hidden="true" className="size-4" /></button>}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <div className="min-w-0 rounded-lg bg-stone-50 px-2.5 py-2 sm:px-3">
          <p className={label}>進捗</p>
          {quickEdit("status", <span className={"inline-block rounded-full border px-2 py-0.5 text-sm font-bold " + (statusColors[normalizeOrderStatus(order.status)] || statusColors.CANCELED)}>{ORDER_STATUS_LABELS[order.status] || order.status}</span>, "text", ORDER_STATUS_OPTIONS)}
          {hasTracks && <p className="text-[13px] font-medium text-stone-700">納品 {completed} / {tracks.length}曲</p>}
        </div>
        <div className="min-w-0 rounded-lg bg-stone-50 px-2.5 py-2 sm:px-3">
          <p className={label}>納期</p>
          {quickEdit("deadline", <strong className="text-sm text-stone-900 sm:text-base">{deliveryDate?.replaceAll("-", "/") || order.deadline || "未定"}</strong>, "date")}
          {overdue || dueToday ? <p className="text-[13px] font-bold text-red-800">{overdue ? "納期超過" : "本日が納期"}</p>
            : order.deadline && !deliveryDate && <p className="text-[13px] text-stone-700">希望・日付要確認</p>}
        </div>
        <div className="min-w-0 rounded-lg bg-stone-50 px-2.5 py-2 sm:px-3">
          <p className={label}>{order.confirmedPrice === null ? "見積額" : "確定金額"}</p>
          <p className="flex min-h-11 items-center text-base font-bold wrap-anywhere text-stone-900 tabular-nums sm:text-lg">{yen(order.confirmedPrice ?? order.price)}</p>
        </div>
        <div className="min-w-0 rounded-lg bg-stone-50 px-2.5 py-2 sm:px-3">
          <p className={label}>入金状況</p>
          <p className="flex min-h-11 items-center text-sm font-bold wrap-anywhere text-stone-900 tabular-nums sm:text-base">{paymentSummary}</p>
        </div>
      </div>
      {(order.isTest || order.revenueOnHold || order.isArchived) && <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
        {order.isTest && <span className="rounded-md bg-purple-50 px-2 py-1 text-purple-900">テスト・集計対象外</span>}
        {order.revenueOnHold && <span className="rounded-md bg-amber-50 px-2 py-1 text-amber-900">売上計上保留</span>}
        {order.isArchived && <span className="rounded-md bg-stone-100 px-2 py-1 text-stone-700">アーカイブ</span>}
      </div>}
    </header>

    <Tabs.Root value={tab} onValueChange={setTab}>
      <Tabs.List ref={tabList} aria-label="依頼詳細のセクション" className="grid grid-cols-4 gap-1 rounded-xl border border-stone-200 bg-white p-1">
        {sections.map(([value, name]) => <Tabs.Tab key={value} value={value}
          className="min-h-11 min-w-0 rounded-lg px-1 text-[13px] font-semibold text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-orange-700 data-active:bg-orange-50 data-active:text-orange-900 data-active:ring-1 data-active:ring-orange-200 data-active:ring-inset sm:px-4 sm:text-sm">{name}</Tabs.Tab>)}
      </Tabs.List>

      <Tabs.Panel keepMounted value="overview" className="mt-3 sm:mt-4">
        <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(16rem,1fr)]">
          <section className={card}>
            <form onSubmit={saveDraft} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={heading}>ご依頼内容</h2>
                {draft === null && <button type="button" className={button} onClick={() => { setDraft({}); setDraftError(""); }}><Edit2 aria-hidden="true" className="size-4" />詳細情報を編集</button>}
              </div>
              <dl className="grid gap-x-4 gap-y-3 min-[420px]:grid-cols-2">
                {order.planId && <Field name={hasTracks ? "1曲目のプラン" : "プラン"}>{order.planId}</Field>}
                {businessBudget && <Field name="ご予算">{businessBudget}</Field>}
                {draft && order.customerType === "BUSINESS" && <Field name="会社名">{draftField("companyName", "会社名")}</Field>}
                {draft && <Field name={hasTracks ? "依頼見出しの曲名" : "曲名"}>{draftField("songTitle", "曲名")}</Field>}
                {(!hasTracks || draft) && <>
                  {hasVocalKey && (order.vocalKey || draft) && <Field name={hasTracks ? "1曲目の歌唱キー（依頼情報）" : "歌唱キー"}>{draftField("vocalKey", "歌唱キー")}</Field>}
                  {original && (order.genre || draft) && <Field name={hasTracks ? "1曲目の希望ジャンル（依頼情報）" : "希望ジャンル"}>{draftField("genre", "希望ジャンル")}</Field>}
                  {original && (order.lyricsStatus || draft) && <Field name="作詞の有無">{draftField("lyricsStatus", "作詞の有無")}</Field>}
                  {original && (order.vocalGuideStatus || draft) && <Field name="仮歌の有無">{draftField("vocalGuideStatus", "仮歌の有無")}</Field>}
                  {(order.options || draft) && <Field name={hasTracks ? "1曲目のオプション（依頼情報）" : "オプション"}>{draftField("options", "オプション", true)}</Field>}
                </>}
              </dl>
              <div className="space-y-1.5 border-t border-stone-100 pt-3">
                <h3 className="text-sm font-bold text-stone-800">ご要望・メッセージ</h3>
                {draft ? draftField("message", "ご要望・メッセージ", true) : <>
                  <p className="text-sm leading-relaxed wrap-anywhere whitespace-pre-wrap text-stone-800">{message ? (showMessage || message === messagePreview ? message : messagePreview + "…") : "メッセージはありません"}</p>
                  {message !== messagePreview && <button type="button" aria-expanded={showMessage} className="min-h-11 text-sm font-semibold text-orange-800 underline underline-offset-4" onClick={() => setShowMessage(!showMessage)}>{showMessage ? "折りたたむ" : "全文を表示"}</button>}
                </>}
              </div>
              {draft && <div className="flex flex-wrap gap-2">
                <button type="submit" className={primary} disabled={busy}>詳細情報を保存</button>
                <button type="button" className={button} disabled={busy} onClick={() => setDraft(null)}>キャンセル</button>
                {draftError && <p role="alert" className="basis-full text-sm text-red-800">{draftError}</p>}
              </div>}
            </form>
          </section>

          <div className="grid gap-3 sm:gap-4">
            {showAssets && <section className={card}>
              <h2 className={heading}>{hasTracks ? "曲別の進捗" : "制作素材"}</h2>
              {hasTracks ? <p className="mt-2 text-sm text-stone-700">{tracks.length}曲中 {completed}曲 納品済み</p> : <div className="mt-2 flex flex-wrap items-center gap-2">
                {order.materialsUrl ? <OrderAssetLink label="素材" url={order.materialsUrl} /> : <span className="text-sm font-medium text-stone-700">素材未提出</span>}
                {order.referenceUrl && <OrderAssetLink label="参考曲" url={order.referenceUrl} />}
              </div>}
              <button type="button" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-orange-800 hover:underline" onClick={() => openTab("production")}>{hasTracks ? "曲一覧を開く" : "制作・納品を開く"}<ArrowRight aria-hidden="true" className="size-4" /></button>
            </section>}
            <section className={card}>
              <h2 className={heading}>希望連絡手段</h2>
              <p className="mt-2 text-sm font-semibold text-stone-800">{contactMethod || "未指定"}</p>
              <button type="button" className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-orange-800 hover:underline" onClick={() => openTab("intake")}>連絡先を開く<ArrowRight aria-hidden="true" className="size-4" /></button>
            </section>
          </div>
        </div>
      </Tabs.Panel>

      <Tabs.Panel keepMounted value="production" className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
        {hasTracks && <OrderTracksEditor orderId={order.id} orderStatus={order.status} tracks={tracks} />}
        {!hasTracks && showAssets && <section className={card}>
          <h2 className={heading}>素材・参考曲</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {order.materialsUrl ? <OrderAssetLink label="素材" url={order.materialsUrl} /> : <span className="text-sm text-stone-700">素材未提出</span>}
            {order.referenceUrl && <OrderAssetLink label="参考曲" url={order.referenceUrl} />}
          </div>
          {order.referenceUrl && order.referenceFidelity && <p className="mt-2 text-sm text-stone-700">参考曲との近さ　{REFERENCE_FIDELITY_OPTIONS.find(option => option.value === order.referenceFidelity)?.label ?? order.referenceFidelity}</p>}
          {(order.materialsUrl || order.referenceUrl) && <details className="mt-2 text-sm text-stone-700">
            <summary className="w-fit cursor-pointer py-2 font-semibold">URLを表示</summary>
            <dl className="space-y-2">{order.materialsUrl && <Field name="素材URL">{order.materialsUrl}</Field>}{order.referenceUrl && <Field name="参考曲URL">{order.referenceUrl}</Field>}</dl>
          </details>}
        </section>}
        <section className={card + " flex flex-wrap items-center justify-between gap-2"}>
          <h2 className={heading}>フィードバック用メモ</h2>
          <Link href={"/admin/orders/" + encodeURIComponent(order.id) + "/feedback"} className={button}>メモを入力・コピー</Link>
        </section>
      </Tabs.Panel>

      <Tabs.Panel keepMounted value="intake" className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
        <section className={card}>
          <h2 className={heading}>連絡先</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field name="希望連絡手段"><strong>{contactMethod || "未指定"}</strong></Field>
            <Field name={order.customerType === "BUSINESS" ? "担当者" : "活動名・お名前"}>{order.clientName}</Field>
            {order.clientEmail && <Field name="メールアドレス"><span className="inline-flex max-w-full items-center gap-2">
              <span className="min-w-0 wrap-anywhere">{order.clientEmail}</span>
              <button type="button" aria-label="メールアドレスをコピー" className="grid size-11 shrink-0 place-items-center rounded-lg text-stone-700 hover:bg-stone-100" onClick={() => void copyOrderText(order.clientEmail)}><Copy aria-hidden="true" className="size-4" /></button>
            </span></Field>}
            {order.twitterId && <Field name="X"><a href={"https://x.com/" + encodeURIComponent(order.twitterId.replace(/^@/, ""))} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-orange-800 underline">{order.twitterId}</a></Field>}
            {(order.discordId || contactMethod === "Discord") && <Field name="Discord ID">
              {quickEdit("discordId", order.discordId || "未設定")}
              {order.discordId && <button type="button" className="min-h-11 text-sm font-semibold text-orange-800 underline" onClick={() => void copyOrderText(order.discordId!)}>Discord IDをコピー</button>}
            </Field>}
          </dl>
        </section>
        <section className={card}>
          <h2 className={heading}>受付情報</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field name="受付日時">{dateTime(order.createdAt)}</Field>
            <Field name="最終更新日時">{dateTime(order.updatedAt)}</Field>
            <Field name="顧客区分">{order.isRepeater ? "リピーター" : "新規"}</Field>
            {order.deadline && !deliveryDate && <Field name="希望納期（登録内容）">{order.deadline}</Field>}
            {!hasTracks && order.activityPurpose && <Field name="保存済みの活動用途"><span>{order.activityPurpose}</span><p className="mt-1 text-[13px] text-stone-600">フォームの初期値を含みます</p></Field>}
            {!order.discordId && contactMethod !== "Discord" && <Field name="Discord ID">{quickEdit("discordId", "未設定")}</Field>}
          </dl>
        </section>
        {businessIntake}
        {businessManagement && <button type="button" className={button} onClick={() => openTab("finance")}>法人の請求情報・対応履歴の編集へ<ArrowRight aria-hidden="true" className="size-4 shrink-0" /></button>}
      </Tabs.Panel>

      <Tabs.Panel keepMounted value="finance" className="mt-3 space-y-3 sm:mt-4 sm:space-y-4">
        <section className={card + " flex flex-wrap items-center justify-between gap-2"}>
          <h2 className={heading}>クライアント向け見積書</h2>
          <div className="flex flex-wrap gap-2">
            <Link href={estimateUrl} className={primary}>見積書を作成</Link>
            <Link href={"/admin/estimates?" + new URLSearchParams({ order: order.id })} className={button}>この依頼の見積書</Link>
          </div>
        </section>
        <OrderFinanceEditor key={JSON.stringify([order.id, order.status, order.price, order.options, order.serviceType])} order={financeOrder} availableOptions={availableOptions} onSaved={updated => { setSavedOrder(updated); setPaymentSnapshot(updated); }} />
        <section className={card}>
          <h2 className={heading}>支払方法・料金内訳</h2>
          <dl className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field name="お支払い方法">{quickEdit("paymentMethod", paymentMethod || "未設定", "text", paymentOptions)}</Field>
            <Field name="基本料金（内訳用）">{quickEdit("basePrice", yen(order.basePrice), "number")}</Field>
            <Field name="オプション料金（内訳用）">{quickEdit("optionPrice", yen(order.optionPrice), "number")}</Field>
          </dl>
          <OrderSaleNote sale={sale} price={order.price} />
        </section>
        {businessManagement}
      </Tabs.Panel>
    </Tabs.Root>
  </div>;
}
