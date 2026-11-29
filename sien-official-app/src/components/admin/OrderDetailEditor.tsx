"use client";
import type { OrderRecord } from "@/lib/admin-types";
import { ADMIN_PAYMENT_OPTIONS, normalizePaymentMethod } from "@/lib/order-payment";
import { ORDER_STATUS_LABELS as STATUS_LABELS, ORDER_STATUS_COLORS as STATUS_COLORS, ORDER_STATUS_OPTIONS, normalizeOrderStatus } from "@/lib/order-status";
import type { OrderSale } from "@/lib/admin-order-sales";
import { OrderSaleNote } from "@/components/admin/OrderSaleNote";

import { useState, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { parseAdminMoney, patchAdminOrder, syncAdminDeadline } from "@/lib/admin-order-client";
import { Copy, Edit2, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";

type Order = OrderRecord;
type AudioTrack = { position: number; songTitle: string; materialsUrl: string; referenceUrl: string };
type TextField = { [K in keyof Order]: Order[K] extends string | null ? K : never }[keyof Order]; // 簡易的な型定義
const editableLabels: Partial<Record<keyof Order, string>> = {
  status: "ステータス",
  deadline: "納期",
  paymentMethod: "お支払い方法",
  basePrice: "基本料金",
  optionPrice: "オプション料金",
  discordId: "Discord ID",
};

export function OrderDetailEditor({ initialOrder, sale, audioTracks = [], children }: { initialOrder: Order; sale?: OrderSale; audioTracks?: AudioTrack[]; children?: ReactNode }) {
  const router = useRouter();
  const [savedOrder, setSavedOrder] = useState<Order | null>(null);
  const order = savedOrder && new Date(savedOrder.updatedAt).getTime() >= new Date(initialOrder.updatedAt).getTime() ? savedOrder : initialOrder;
  const [editingField, setEditingField] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const savingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  // ハイブリッド型のための全体編集モード状態
  const [isEditMode, setIsEditMode] = useState(false);
  const [bulkEditData, setBulkEditData] = useState<Partial<Order>>({});

  const handleCopyText = async (text: string | null) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast.success("コピーしました");
    } catch {
      toast.error("コピーできませんでした。表示されているテキストを選択してコピーしてください。");
    }
  };

  const handleCopyEmail = () => void handleCopyText(order.clientEmail);

  const renderAudioUrl = (label: string, url: string | null, emptyText: string) => {
    const href = url?.trim();
    const canOpen = href && URL.canParse(href) && ["http:", "https:"].includes(new URL(href).protocol);
    return <div className="min-w-0">
      <p className="text-xs font-semibold text-stone-600">{label}</p>
      <p className="mt-1 text-sm wrap-anywhere text-stone-800">{url || <span className="text-stone-500">{emptyText}</span>}</p>
      {url && <div className="mt-2 flex flex-wrap gap-2">
        {canOpen && <a aria-label={`${label}を開く`} href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-orange-50 px-3 text-xs font-bold text-orange-800 hover:bg-orange-100"><ExternalLink aria-hidden="true" className="size-3.5" />開く</a>}
        <button type="button" aria-label={`${label}をコピー`} onClick={() => void handleCopyText(url)} className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-stone-200 px-3 text-xs font-bold text-stone-700 hover:bg-stone-50"><Copy aria-hidden="true" className="size-3.5" />コピー</button>
      </div>}
    </div>;
  };

  const renderTwitterLink = (twitterId: string | null) => {
    if (!twitterId) return <span className="text-slate-400">未設定</span>;
    const url = twitterId.startsWith('@') ? `https://x.com/${twitterId.slice(1)}` : `https://x.com/${twitterId}`;
    return (
      <a href={url} target="_blank" rel="noreferrer" className="text-blue-600 hover:text-blue-700 underline underline-offset-2">
        {twitterId}
      </a>
    );
  };

  const startEditing = (field: string, initialVal: unknown) => {
    if (savingRef.current) return;
    setEditingField(field);
    const value = initialVal === null || initialVal === undefined ? "" : String(initialVal);
    setEditValue(field === "status" ? normalizeOrderStatus(value) : field === "paymentMethod" ? normalizePaymentMethod(value) : value);
  };

  const saveEdit = async () => {
    if (!editingField || savingRef.current) return;
    const field = editingField;
    if (field === "status" && editValue === "COMPLETED" && order.trackCount > 1 && order.status !== "COMPLETED" && !window.confirm(`全${order.trackCount}曲を納品済みにしますか？`)) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const value = ["basePrice", "optionPrice"].includes(field) ? parseAdminMoney(editValue) : editValue.trim() || null;
      setSavedOrder(await patchAdminOrder(order.id, { [field]: value }));
      router.refresh();
      setEditingField(null);
      toast.success("保存しました");
      if (field === "deadline" && typeof value === "string") {
        try { toast.success(await syncAdminDeadline(order.id, value)); }
        catch (error) { toast.error(error instanceof Error ? error.message : "納期は保存しましたが、カレンダー同期に失敗しました"); }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存に失敗しました");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleBulkSave = async () => {
    if (savingRef.current) return;
    if (bulkEditData.status === "COMPLETED" && order.trackCount > 1 && order.status !== "COMPLETED" && !window.confirm(`全${order.trackCount}曲を納品済みにしますか？`)) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      setSavedOrder(await patchAdminOrder(order.id, bulkEditData));
      router.refresh();
      toast.success("保存しました");
      setIsEditMode(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存に失敗しました");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const cancelBulkEdit = () => {
    setBulkEditData({});
    setIsEditMode(false);
  };

  const renderEditable = (field: keyof Order, displayValue: React.ReactNode, type: 'text' | 'number' | 'textarea' | 'select' | 'date' = 'text', options?: {value: string, label: string}[], placeholder: string = "未設定") => {
    const label = editableLabels[field] || field;
    if (editingField === field) {
      return (
        <div className="flex w-full flex-wrap items-start gap-2">
          {type === 'textarea' ? (
            <textarea aria-label={label} id={`quick-${field}`}
              autoFocus disabled={isSaving}
              value={editValue}
              onChange={e => setEditValue(e.target.value)}
              className="w-full border border-slate-300 rounded p-2 text-sm outline-none focus:ring-2 focus:ring-orange-500 min-h-[120px]"
              placeholder={placeholder}
            />
          ) : type === 'select' ? (
            <select aria-label={label} id={`quick-${field}`}
              autoFocus disabled={isSaving}
              value={editValue}
              onChange={e => {
                setEditValue(e.target.value);
              }}
              className="min-h-9 min-w-0 flex-1 basis-28 rounded border border-slate-300 p-1.5 text-sm outline-none focus:ring-2 focus:ring-orange-500"
            >
              {field !== "status" && <option value="">未設定</option>}
              {options?.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
            </select>
          ) : (
            <input aria-label={label} id={`quick-${field}`}
              type={type}
              autoFocus disabled={isSaving}
              value={editValue}
              onChange={e => setEditValue(e.target.value)}
              onKeyDown={e => { if(e.key === 'Enter') { e.preventDefault(); void saveEdit(); } if(e.key === 'Escape' && !savingRef.current) setEditingField(null); }}
              onClick={e => {
                if (type === 'date') {
                  try {
                    if ('showPicker' in HTMLInputElement.prototype) {
                      (e.target as HTMLInputElement).showPicker();
                    }
                  } catch {}
                }
              }}
              placeholder={placeholder}
              className="min-h-9 min-w-0 flex-1 basis-28 rounded border border-slate-300 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-orange-500"
            />
          )}
          <div className="flex shrink-0 gap-1">
            <button type="button" disabled={isSaving} onClick={saveEdit} className="min-h-9 rounded bg-orange-700 px-2 text-xs font-bold text-white hover:bg-orange-800">{isSaving ? "保存中…" : "保存"}</button>
            <button type="button" disabled={isSaving} onClick={() => setEditingField(null)} className="min-h-9 rounded bg-stone-100 px-2 text-xs font-bold text-stone-700 hover:bg-stone-200">取消</button>
          </div>
        </div>
      );
    }

    return (
      <button type="button" disabled={isSaving} aria-label={`${label}を編集`} aria-describedby={`quick-value-${field}`} onClick={() => startEditing(field, order[field])}
        className="group flex min-h-9 w-full items-center justify-between gap-2 rounded-md pr-1 text-left transition-colors hover:bg-orange-50 disabled:cursor-not-allowed"
      >
        <span id={`quick-value-${field}`} className="min-w-0 flex-1 wrap-anywhere">{displayValue}</span>
        <Edit2 aria-hidden="true" className="size-3.5 shrink-0 text-stone-500 group-hover:text-orange-800" />
      </button>
    );
  };

  const renderHybridField = (field: TextField, label: string, type: 'text' | 'textarea' | 'select' = 'text', options?: {value: string, label: string}[]) => {
    const value = isEditMode && bulkEditData[field] !== undefined ? bulkEditData[field] : order[field];

    if (!isEditMode) {
      let displayVal = value;
      if (type === 'select' && options) {
        displayVal = options.find(o => o.value === value)?.label || value;
      }
      return <span className={`font-medium ${displayVal ? 'text-slate-800' : 'text-slate-400'}`}>{displayVal || "未設定"}</span>;
    }

    if (type === 'textarea') {
      return (
        <textarea disabled={isSaving} aria-label={label} id={`detail-${field}`}
          value={value || ""}
          onChange={e => setBulkEditData(prev => ({...prev, [field]: e.target.value}))}
          className="w-full border border-slate-300 rounded p-2 text-sm outline-none focus:ring-2 focus:ring-orange-500 min-h-[80px]"
        />
      );
    }

    if (type === 'select') {
      return (
        <select disabled={isSaving} aria-label={label} id={`detail-${field}`}
          value={value || ""}
          onChange={e => setBulkEditData(prev => ({...prev, [field]: e.target.value}))}
          className="w-full border border-slate-300 rounded p-1.5 text-sm outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="">未設定</option>
          {options?.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
      );
    }

    return (
      <input disabled={isSaving} aria-label={label} id={`detail-${field}`}
        type="text"
        value={value || ""}
        onChange={e => setBulkEditData(prev => ({...prev, [field]: e.target.value}))}
        className="w-full border border-slate-300 rounded px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-orange-500"
      />
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-4 shadow-xs sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="order-overview-heading" className="min-w-0 text-xl font-bold wrap-anywhere text-stone-900 sm:text-2xl">{order.songTitle || "曲名未設定"}</h2>
            {order.trackCount > 1 && <span className="text-sm font-semibold text-orange-800">全{order.trackCount}曲</span>}
          </div>
          <p className="mt-1 text-sm font-medium wrap-anywhere text-stone-600">{order.companyName || order.clientName || "依頼者名未設定"}</p>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {isEditMode ? (
            <>
              <button disabled={isSaving} onClick={cancelBulkEdit} className="px-4 py-2 text-sm font-bold text-slate-500 bg-white border border-slate-200 rounded-lg hover:bg-slate-50">キャンセル</button>
              <button disabled={isSaving} onClick={handleBulkSave} className="px-4 py-2 text-sm font-bold text-white bg-slate-800 rounded-lg hover:bg-slate-700 shadow-sm">保存して閲覧モードに戻る</button>
            </>
          ) : (
            <button onClick={() => { setBulkEditData({}); setIsEditMode(true); }} className="px-4 py-2 text-sm font-bold text-slate-700 bg-white border border-slate-200 shadow-sm rounded-lg hover:bg-slate-50 flex items-center gap-2">
              <Edit2 className="w-4 h-4" />
              詳細情報を編集する
            </button>
          )}
        </div>
      </header>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <div className="bg-white border rounded-2xl shadow-sm overflow-hidden md:col-start-1 md:row-start-1">
          <div className="bg-slate-50/50 px-5 py-3 border-b flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-600 flex items-center gap-1.5">
              基本情報
            </h2>
          </div>
          <div className="p-4 grid grid-cols-2 gap-3 sm:px-5">
            {order.customerType === "BUSINESS" && <div className="col-span-2"><p className="text-[11px] font-bold text-slate-400 mb-1">会社名</p>{renderHybridField('companyName', '会社名')}</div>}
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1">{order.customerType === "BUSINESS" ? "ご担当者名" : "お名前"}</p>
              <span className="font-bold text-slate-800">{order.clientName}</span>
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1 flex items-center justify-between">
                メールアドレス
                <button onClick={handleCopyEmail} className="text-slate-400 hover:text-slate-600 p-0.5 rounded" title="コピー">
                  <Copy className="w-3 h-3" />
                </button>
              </p>
              <span className="text-sm font-medium text-slate-700 break-all">{order.clientEmail}</span>
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1">X (Twitter)</p>
              {renderTwitterLink(order.twitterId)}
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1 flex items-center justify-between">
                Discord ID
                {order.discordId && (
                  <button onClick={() => handleCopyText(order.discordId)} className="text-slate-400 hover:text-slate-600 p-0.5 rounded" title="コピー">
                    <Copy className="w-3 h-3" />
                  </button>
                )}
              </p>
              {renderEditable('discordId', <span className="font-bold text-slate-800">{order.discordId || <span className="text-slate-400 font-normal">未設定</span>}</span>)}
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1">顧客ステータス</p>
              {order.isRepeater ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-100">リピーター</span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-100">新規</span>
              )}
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-400 mb-1">希望する連絡手段</p>
              <span className="font-bold text-slate-800">{order.contactMethod === "EMAIL" ? "メール" : order.contactMethod || <span className="text-slate-400 font-normal">未設定</span>}</span>
            </div>
            <div className="col-span-2 grid grid-cols-2 gap-4 border-t border-slate-100 pt-3 mt-1">
              <div>
                <p className="text-[11px] font-bold text-slate-400 mb-1">受付日時 (作成日時)</p>
                <span className="text-xs font-medium text-slate-600">
                  {order.createdAt ? new Date(order.createdAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : <span className="text-slate-400">不明</span>}
                </span>
              </div>
              <div>
                <p className="text-[11px] font-bold text-slate-400 mb-1">最終更新日時</p>
                <span className="text-xs font-medium text-slate-600">
                  {order.updatedAt ? new Date(order.updatedAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : <span className="text-slate-400">不明</span>}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white border rounded-2xl shadow-sm overflow-hidden md:col-start-1 md:row-start-2">
          <div className="bg-slate-50/50 px-5 py-3 border-b flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-700 flex items-center gap-1.5">
              ご依頼内容・楽曲情報
            </h2>
          </div>
          <div className="p-4 sm:px-5 grid grid-cols-1 gap-3">
            <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold text-slate-500 mt-1">サービス種別</span>
              <span className="font-medium text-slate-800">
                {order.serviceType === "MIX" ? "MIX・マスタリング" : order.serviceType === "ORIGINAL" ? "オリジナル楽曲制作" : order.serviceType === "GUIDE" ? "ボーカルガイド作成" : order.serviceType === "BUSINESS" ? "法人のお問い合わせ" : order.serviceType}
              </span>
            </div>
            <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold text-slate-500 mt-1">プラン名</span>
              <span className="font-medium text-slate-800">
                {order.planId || <span className="text-slate-400">指定なし</span>}
              </span>
            </div>
            <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold text-slate-500 mt-1">曲名</span>
              {renderHybridField('songTitle', '曲名')}
            </div>
            <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
              <span className="text-[11px] font-bold text-slate-500 mt-1">歌唱キー</span>
              {renderHybridField('vocalKey', '歌唱キー')}
            </div>

            {order.serviceType === "ORIGINAL" && (
              <>
                <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
                  <span className="text-[11px] font-bold text-slate-500 mt-1">希望ジャンル</span>
                  {renderHybridField('genre', '希望ジャンル')}
                </div>
                <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
                  <span className="text-[11px] font-bold text-slate-500 mt-1">作詞の有無</span>
                  {renderHybridField('lyricsStatus', '作詞の有無')}
                </div>
                <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start border-b border-slate-100 pb-2">
                  <span className="text-[11px] font-bold text-slate-500 mt-1">仮歌の有無</span>
                  {renderHybridField('vocalGuideStatus', '仮歌の有無')}
                </div>
              </>
            )}

            <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start">
              <span className="text-[11px] font-bold text-slate-500 mt-1">オプション</span>
              {renderHybridField('options', 'オプション', 'textarea')}
            </div>
            {order.activityPurpose && <div className="grid grid-cols-[100px_minmax(0,1fr)] items-start">
              <span className="mt-1 text-[11px] font-bold text-slate-500">活動用途</span>
              <span className="font-medium wrap-anywhere text-slate-800">{order.activityPurpose}</span>
            </div>}
            <div className="space-y-1 border-t border-slate-100 pt-3">
              <h3 className="text-xs font-bold text-slate-600">ご要望・メッセージ</h3>
              {isEditMode ? (
                renderHybridField('message', 'ご要望・メッセージ', 'textarea')
              ) : (
                <div className="text-sm whitespace-pre-wrap wrap-anywhere leading-relaxed text-slate-700">
                  {order.message || <span className="text-slate-400">メッセージはありません</span>}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-4 md:col-start-2 md:row-span-2 md:row-start-1">
          <section aria-labelledby="order-audio-heading" className="overflow-hidden rounded-2xl border bg-white shadow-sm">
            <h2 id="order-audio-heading" className="border-b bg-slate-50/50 px-5 py-3 text-sm font-bold text-slate-700">音源・参考URL</h2>
            <div className="space-y-4 p-4 sm:px-5">
              {audioTracks.length ? audioTracks.map(track => <div key={track.position} className="space-y-3 border-b border-stone-100 pb-3 last:border-0 last:pb-0">
                <h3 className="text-sm font-bold text-stone-800">{track.position}. {track.songTitle}</h3>
                {renderAudioUrl(`${track.position}曲目の素材提出URL`, track.materialsUrl, "未提出")}
                {renderAudioUrl(`${track.position}曲目の参考曲URL`, track.referenceUrl, "なし")}
              </div>) : <>
                {renderAudioUrl("素材提出URL", order.materialsUrl, "未提出")}
                {renderAudioUrl("参考曲URL", order.referenceUrl, "なし")}
              </>}
              <div className="border-t border-stone-100 pt-3 text-sm">
                <p className="mb-1 text-xs font-semibold text-stone-600">リファレンス再現度</p>
                <span className="font-medium text-slate-800">
                  {order.referenceFidelity === "1" && "1. お任せ"}
                  {order.referenceFidelity === "2" && "2. 参考にしつつお任せ"}
                  {order.referenceFidelity === "3" && "3. 完全準拠"}
                  {!order.referenceFidelity && <span className="text-slate-400">未設定</span>}
                </span>
              </div>
            </div>
          </section>
          <section aria-labelledby="order-payment-heading" className="rounded-2xl border bg-white px-5 py-3 shadow-sm">
            <h2 id="order-payment-heading" className="text-sm font-bold text-slate-700">お支払い方法</h2>
            {renderEditable('paymentMethod',
              <span className="font-bold text-slate-800">{order.paymentMethod ? normalizePaymentMethod(order.paymentMethod) : <span className="text-slate-400 font-normal">未設定</span>}</span>,
              'select',
              order.paymentMethod && !ADMIN_PAYMENT_OPTIONS.some(option => option.value === normalizePaymentMethod(order.paymentMethod!))
                ? [...ADMIN_PAYMENT_OPTIONS, { value: order.paymentMethod, label: `${order.paymentMethod}（現在の値）` }]
                : ADMIN_PAYMENT_OPTIONS
            )}
          </section>
        </div>
      </div>

      <section aria-labelledby="order-management-heading" className="space-y-3 rounded-2xl border bg-white px-5 py-4 shadow-sm">
        <h2 id="order-management-heading" className="text-sm font-bold text-slate-700">進捗・料金内訳</h2>
        <div role="group" aria-label="ステータス・納期・料金内訳" className="grid gap-x-5 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="min-w-0">
            <p className="text-sm font-medium text-stone-600">ステータス</p>
            {renderEditable('status',
              <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-sm font-semibold ${STATUS_COLORS[normalizeOrderStatus(order.status)] || "bg-slate-100 text-slate-700"}`}>
                {STATUS_LABELS[order.status] || order.status}
              </span>,
              'select',
              ORDER_STATUS_OPTIONS.map(({ value, label }) => ({ value, label }))
            )}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-stone-600">納期</p>
            {renderEditable('deadline', <span className="font-semibold text-stone-900">{order.deadline || <span className="font-medium text-stone-600">納期未定</span>}</span>, 'date')}
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 mb-1">基本料金 (内訳用)</p>
            {renderEditable('basePrice', <span className="font-bold text-slate-800">{order.basePrice !== null ? `¥${order.basePrice.toLocaleString()}` : <span className="text-slate-400 font-normal">未入力</span>}</span>, 'number')}
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 mb-1">オプション料金 (内訳用)</p>
            {renderEditable('optionPrice', <span className="font-bold text-slate-800">{order.optionPrice !== null ? `¥${order.optionPrice.toLocaleString()}` : <span className="text-slate-400 font-normal">未入力</span>}</span>, 'number')}
          </div>
        </div>
        <OrderSaleNote sale={sale} price={order.price} />
      </section>

      {children}
    </div>
  );
}
