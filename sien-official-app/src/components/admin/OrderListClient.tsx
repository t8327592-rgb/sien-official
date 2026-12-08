"use client";
import Link from "next/link";
import { type OrderFilters, parseOrderFilters, orderFilterUrl, matchesOrderDue, matchesOrderStatus, compareOrderDeadlines, todayInJapan } from "@/lib/admin-order-filters";
import { ORDER_STATUS_LABELS as STATUS_LABELS, ORDER_STATUS_OPTIONS as STATUS_OPTIONS } from "@/lib/order-status";
import type { OrderRecord } from "@/lib/admin-types";
import { OrderListFilters } from "@/components/admin/OrderListFilters";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, Trash2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { parseAdminMoney, patchAdminOrder, syncAdminDeadline, setClientRepeater } from "@/lib/admin-order-client";
import { sameEstimateClient } from "@/lib/estimates";
import { orderQuoteBasis, quoteDifferenceLabel, type OrderQuoteBasis } from "@/lib/order-quote";

// orderの型定義（簡易版）
type Order = OrderRecord;
type OrderListProps = {
  initialOrders: Order[];
  trackTitles?: Record<string, string[]>;
  quoteBases?: Record<string, OrderQuoteBasis | null>;
  archived?: boolean;
  initialFilters?: OrderFilters;
  today?: string;
  customer?: string;
  tests?: string;
};

function OrderIdentity({ order, detailHref }: { order: Order; detailHref: string }) {
  const requester = order.companyName || order.clientName;

  return (
    <div className="min-w-0">
      <Link href={detailHref} onClick={event => event.stopPropagation()} className="group/identity block rounded-sm">
        <span className="flex min-w-0 items-baseline gap-2 text-base font-bold text-slate-900 group-hover/identity:text-orange-800 xl:text-sm">
          <span className="truncate underline decoration-slate-300 underline-offset-4" title={order.songTitle || undefined}>{order.songTitle || "曲名未設定"}</span>
          {order.trackCount > 1 && <span className="shrink-0 text-xs font-semibold text-orange-800">全{order.trackCount}曲</span>}
        </span>
        <span className="mt-0.5 flex min-w-0 items-baseline gap-2 text-xs">
          <span className="truncate font-medium text-slate-700" title={requester}>{requester}</span>
          <span className="shrink-0 text-slate-500">{order.customerType === "BUSINESS" ? "法人" : "個人"}{order.isTest && " · テスト"}</span>
        </span>
      </Link>
      {order.clientEmail && <p className="mt-0.5 text-xs text-slate-500 wrap-anywhere xl:truncate" title={order.clientEmail}>{order.clientEmail}</p>}
    </div>
  );
}

export function OrderListView({ filterKey, ...props }: OrderListProps & { filterKey: string }) {
  const [expanded, setExpanded] = useState(false);
  return <OrderListClient key={filterKey} {...props} filtersExpanded={expanded} onToggleFilters={() => setExpanded(value => !value)} />;
}

export function OrderListClient({ initialOrders, trackTitles = {}, quoteBases = {}, archived = false, initialFilters = parseOrderFilters({}), today = todayInJapan(), customer = "ALL", tests = "hide", filtersExpanded = false, onToggleFilters }: OrderListProps & { filtersExpanded?: boolean; onToggleFilters?: () => void }) {
  const router = useRouter();
  const listQuery = new URLSearchParams(orderFilterUrl(initialFilters, archived).split("?")[1]);
  if (customer !== "ALL") listQuery.set("customer", customer);
  if (tests !== "hide") listQuery.set("tests", tests);
  const detailHref = (id: string) => "/admin/orders/" + encodeURIComponent(id) + "?" + new URLSearchParams({ from: listQuery.toString() });

  const [orders, setOrders] = useState<Order[]>(initialOrders);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedOrders = orders.filter(order => selectedIds.includes(order.id));
  const toggleEstimate = (order: Order) => {
    if (selectedIds.includes(order.id)) { setSelectedIds(previous => previous.filter(id => id !== order.id)); return; }
    if (selectedOrders.length >= 100) { toast.error("一括見積は100件まで選択できます"); return; }
    if (!sameEstimateClient([...selectedOrders, order])) { toast.error("同じ氏名・メール・会社名・顧客区分の依頼だけ選択できます"); return; }
    setSelectedIds(previous => [...previous, order.id]);
  };
  const estimateCheckbox = (order: Order) => <label className="inline-flex items-center gap-2 p-2 text-xs text-slate-600" onClick={event => event.stopPropagation()}><input type="checkbox" className="size-4" aria-label={`${order.songTitle || "楽曲名未設定"}を見積書に選択`} checked={selectedIds.includes(order.id)} onChange={() => toggleEstimate(order)} /><span className="xl:sr-only">見積書に選択</span></label>;
  const activeTab = archived && initialFilters.status === "ALL" ? "ALL" : initialFilters.status === "COMPLETED" ? "COMPLETED" : initialFilters.status === "CANCELED" ? "CANCELED" : "IN_PROGRESS";
  const [lastArchived, setLastArchived] = useState<Order | null>(null);
  const [sortOrder, setSortOrder] = useState<OrderFilters["sort"]>(initialFilters.sort);
  const [serviceFilter, setServiceFilter] = useState<string>(initialFilters.service);
  const [searchQuery, setSearchQuery] = useState<string>(initialFilters.q);
  const pendingFilters = useRef({ filters: initialFilters, customer, tests, path: "" });

  const [editingStatusId, setEditingStatusId] = useState<string | null>(null);
  const savingRef = useRef(false);
  const [isSaving, setIsSaving] = useState(false);

  // インライン編集用の状態
  const [editingField, setEditingField] = useState<{orderId: string, field: "deadline" | "price"} | null>(null);
  const [editValue, setEditValue] = useState<string>("");

  const dropdownRef = useRef<HTMLDivElement>(null);

  // ポップアップの外側をクリックしたら閉じる処理
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setEditingStatusId(null);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleStatusChange = async (orderId: string, newStatus: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (savingRef.current) return;
    const group = orders.find(order => order.id === orderId);
    if (newStatus === "COMPLETED" && group?.trackCount && group.status !== "COMPLETED" && !window.confirm(`全${group.trackCount}曲を納品済みにしますか？`)) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const updated = await patchAdminOrder(orderId, { status: newStatus });
      setOrders(prev => prev.map(o => o.id === orderId ? updated : o));
      setEditingStatusId(null);
      toast.success("ステータスを更新しました");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "更新に失敗しました");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const handleArchive = async (orderId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (savingRef.current) return;
    if (!archived && !window.confirm("この依頼をアーカイブしますか？\nデータは残り、アーカイブ一覧から復元できます。")) return;
    savingRef.current = true; setIsSaving(true);
    try {
      const updated = await patchAdminOrder(orderId, { isArchived: !archived });
      setOrders(prev => prev.filter(o => o.id !== orderId));
      if (!archived) setLastArchived(updated);
      toast.success(archived ? "依頼を復元しました" : "アーカイブしました");
      router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "更新に失敗しました"); }
    finally { savingRef.current = false; setIsSaving(false); }
  };

  const undoArchive = async () => {
    if (!lastArchived || savingRef.current) return;
    savingRef.current = true; setIsSaving(true);
    try {
      const updated = await patchAdminOrder(lastArchived.id, { isArchived: false });
      setOrders(previous => [updated, ...previous.filter(o => o.id !== updated.id)]);
      setLastArchived(null); toast.success("アーカイブを取り消しました"); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "復元に失敗しました"); }
    finally { savingRef.current = false; setIsSaving(false); }
  };

  const toggleRepeater = async (orderId: string, currentStatus: boolean, e: React.MouseEvent) => {
    e.stopPropagation();
    if (savingRef.current) return;
    const newStatus = !currentStatus;
    const order = orders.find(o => o.id === orderId);
    const scope = order?.clientEmail?.trim() ? "同じメールアドレスの依頼すべて（アーカイブ・キャンセルを含む）" : "この依頼";
    if (!window.confirm(`${scope}を「${newStatus ? 'リピーター' : '新規'}」に変更しますか？`)) return;
    savingRef.current = true; setIsSaving(true);
    try {
      const ids = await setClientRepeater(orderId, newStatus);
      const updatedIds = new Set(ids);
      setOrders(prev => prev.map(o => updatedIds.has(o.id) ? { ...o, isRepeater: newStatus } : o));
      toast.success(`${ids.length}件の顧客種別を更新しました`); router.refresh();
    } catch (error) { toast.error(error instanceof Error ? error.message : "更新に失敗しました"); }
    finally { savingRef.current = false; setIsSaving(false); }
  };
  const startEditing = (orderId: string, field: "deadline" | "price", initialValue: string | number | null, e: React.MouseEvent) => {
    e.stopPropagation();
    if (savingRef.current || editingField) return;
    setEditingField({ orderId, field });
    setEditValue(initialValue === null ? "" : String(initialValue));
  };

  const quoteBasisFor = (order: Order) => quoteBases[order.id] ?? orderQuoteBasis(undefined, order);

  const saveEdit = async () => {
    if (!editingField || savingRef.current) return;
    const { orderId, field } = editingField;
    const order = orders.find(item => item.id === orderId);
    if (!order) return;
    savingRef.current = true;
    setIsSaving(true);
    try {
      const value = field === "price" ? parseAdminMoney(editValue) : editValue.trim() || null;
      const body = field === "price"
        ? { price: value, quoteBasis: quoteBasisFor(order)?.amount ?? null, previousPrice: order.price }
        : { formalDeadline: value };
      const updated = await patchAdminOrder(orderId, body);
      setOrders(prev => prev.map(o => o.id === orderId ? updated : o));
      setEditingField(null);
      toast.success("保存しました");
      if (field === "deadline" && (typeof value === "string" || value === null)) {
        try { toast.success(await syncAdminDeadline(orderId, value)); }
        catch (error) { toast.error(error instanceof Error ? error.message : "納期は保存しましたが、カレンダー同期に失敗しました"); }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "保存に失敗しました");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  };

  const editKeys = (event: React.KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation();
    if (event.key === "Enter") {
      event.preventDefault();
      if (editingField?.field === "deadline") void saveEdit();
    }
    if (event.key === "Escape" && !savingRef.current) { event.preventDefault(); setEditingField(null); }
  };
  const editActions = (invalid = false) => <span className="flex justify-end gap-2 mt-1" onClick={event => event.stopPropagation()}>
    <button disabled={isSaving || invalid} onClick={() => void saveEdit()} className="px-2 py-1 rounded bg-slate-800 text-white disabled:opacity-50">{isSaving ? "保存中…" : "保存"}</button>
    <button disabled={isSaving} onClick={() => setEditingField(null)} className="px-2 py-1 rounded border bg-white">取消</button>
  </span>;

  const renderQuote = (order: Order) => {
    const basis = quoteBasisFor(order);
    if (editingField?.orderId !== order.id || editingField.field !== "price") {
      const difference = basis && order.price !== null ? order.price - basis.amount : 0;
      return <button type="button" aria-label="見積もりを編集" onClick={e => startEditing(order.id, "price", order.price, e)} className="rounded px-1 py-0.5 text-right font-bold text-slate-900 hover:bg-orange-50">
        <span className="underline decoration-slate-300 decoration-dashed underline-offset-4">{order.price !== null ? `¥${order.price.toLocaleString("ja-JP")}` : <span className="text-xs font-normal text-slate-500">{basis ? "要見積もり" : "未見積もり"}</span>}</span>
        {difference !== 0 && <span className="mt-0.5 block text-xs font-medium text-slate-600">{quoteDifferenceLabel(difference)}</span>}
      </button>;
    }

    let total: number | null = null;
    let validation = "";
    try { total = parseAdminMoney(editValue); }
    catch (error) { validation = error instanceof Error ? error.message : "金額を確認してください。"; }

    return <div className="min-w-36 space-y-1 text-right text-xs" onClick={event => event.stopPropagation()}>
      <input aria-label="合計金額" aria-invalid={!!validation} disabled={isSaving} autoFocus inputMode="numeric"
        value={editValue} onFocus={event => event.target.select()} onChange={event => setEditValue(event.target.value)} onKeyDown={editKeys}
        placeholder="見積総額" className="w-28 rounded border border-slate-300 px-2 py-1.5 text-right font-bold outline-none focus:ring-2 focus:ring-orange-500" />
      <div aria-live="polite" className="whitespace-normal font-normal text-slate-600">
        {basis ? <p>{basis.source === "receipt" ? "受付時の金額" : "保存済み内訳"} ¥{basis.amount.toLocaleString("ja-JP")}</p> : <p>差額の基準となる金額がありません</p>}
        {validation ? <p className="text-red-700">{validation}</p> : total === null ? order.price !== null && <p>見積もりを未設定に戻します</p> : basis && <p className="font-bold text-orange-800">{quoteDifferenceLabel(total - basis.amount)}</p>}
      </div>
      {editActions(!!validation || total === order.price)}
    </div>;
  };

  // 各タブ用のフィルタリング関数
  const isInProgress = (status: string) => ["PENDING", "ESTIMATING", "WAITING_PAYMENT", "WORKING"].includes(status);
  const isCanceled = (status: string) => status === "CANCELED" || status === "CANCELLED";

  const changeFilters = (update: Partial<OrderFilters>, extra: { customer?: string; tests?: string } = {}) => {
    const pending = pendingFilters.current;
    const filters = { ...pending.filters, q: searchQuery, ...update };
    const nextCustomer = extra.customer ?? pending.customer;
    const nextTests = extra.tests ?? pending.tests;
    const url = new URL(orderFilterUrl(filters, archived), window.location.origin);
    if (nextCustomer !== "ALL") url.searchParams.set("customer", nextCustomer);
    if (nextTests !== "hide") url.searchParams.set("tests", nextTests);
    const path = url.pathname + url.search;
    if (update.service !== undefined) setServiceFilter(update.service);
    if (update.sort !== undefined) setSortOrder(update.sort);
    if (update.q !== undefined) setSearchQuery(update.q);
    if (path === (pending.path || window.location.pathname + window.location.search)) return;
    pendingFilters.current = { filters, customer: nextCustomer, tests: nextTests, path };
    router.replace(path, { scroll: false });
  };

  // ベースとなるフィルタリング (サービス・検索)
  const baseFilteredOrders = orders
    .filter(order => matchesOrderDue(order, initialFilters.due, today))
    .filter((order) => serviceFilter === "ALL" || order.serviceType === serviceFilter)
    .filter((order) => {
      if (!searchQuery) return true;
      const lowerQuery = searchQuery.toLowerCase();
      return (
        (order.companyName && order.companyName.toLowerCase().includes(lowerQuery)) ||
        (order.clientName && order.clientName.toLowerCase().includes(lowerQuery)) ||
        (order.songTitle && order.songTitle.toLowerCase().includes(lowerQuery)) ||
        trackTitles[order.id]?.some(title => title.toLowerCase().includes(lowerQuery)) ||
        (order.clientEmail && order.clientEmail.toLowerCase().includes(lowerQuery))
      );
    });

  // タブ別件数計算
  const inProgressCount = baseFilteredOrders.filter((o) => isInProgress(o.status)).length;
  const completedCount = baseFilteredOrders.filter((o) => o.status === "COMPLETED").length;
  const canceledCount = baseFilteredOrders.filter((o) => isCanceled(o.status)).length;

  // リピート率計算（顧客ベース）
  const uniqueClients = new Map<string, boolean>();
  orders.filter(order => !order.isTest).forEach(order => {
    if (order.clientEmail) {
      const isRepeater = order.isRepeater === true || uniqueClients.get(order.clientEmail);
      uniqueClients.set(order.clientEmail, !!isRepeater);
    }
  });

  const totalClientsCount = uniqueClients.size;
  let repeaterClientsCount = 0;
  uniqueClients.forEach((isRepeater) => {
    if (isRepeater) repeaterClientsCount++;
  });

  const repeatRate = totalClientsCount > 0
    ? Math.round((repeaterClientsCount / totalClientsCount) * 100)
    : 0;

  // 注文ベースのリピート率計算（キャンセルされたものを除く全注文）
  const validOrders = orders.filter((o) => !o.isTest && !isCanceled(o.status));
  const totalValidOrdersCount = validOrders.length;
  const repeatedOrdersCount = validOrders.filter((o) => o.isRepeater).length;
  const orderRepeatRate = totalValidOrdersCount > 0
    ? Math.round((repeatedOrdersCount / totalValidOrdersCount) * 100)
    : 0;

  // 最終的に表示するリスト
  const displayOrders = baseFilteredOrders
    .filter(order => matchesOrderStatus(order.status, initialFilters.status))
    .filter((order) => {
      if (activeTab === "ALL") return true;
      if (activeTab === "IN_PROGRESS") return isInProgress(order.status);
      if (activeTab === "COMPLETED") return order.status === "COMPLETED";
      return isCanceled(order.status);
    })
    .sort((a, b) => {
      if (sortOrder === "deadline") return compareOrderDeadlines(a, b);
      const dateA = new Date(a.createdAt).getTime();
      const dateB = new Date(b.createdAt).getTime();
      return sortOrder === "desc" ? dateB - dateA : dateA - dateB;
    });

  return (
    <div className="space-y-4">
      <nav aria-label="依頼の保管状態" className="flex flex-wrap gap-3 text-sm">
        <Link href="/admin/estimates" className="underline">保存済みの見積書</Link>
        <Link href="/admin/orders" aria-current={!archived ? "page" : undefined} className={!archived ? "font-bold text-orange-700 underline" : "underline"}>通常の依頼</Link>
        <Link href="/admin/orders?archive=1" aria-current={archived ? "page" : undefined} className={archived ? "font-bold text-orange-700 underline" : "underline"}>アーカイブ一覧</Link>
      </nav>
      {selectedOrders.length > 0 && (
        <div className="space-y-3 rounded-xl border border-orange-200 bg-orange-50 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold">見積書用に{selectedOrders.length}件選択中</span>
            <button className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-bold text-white" onClick={() => router.push(`/admin/estimates/new?${new URLSearchParams({ orders: selectedOrders.map(order => order.id).join(",") })}`)}>まとめて見積書を作成</button>
            <button className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={() => setSelectedIds([])}>選択を解除</button>
            <button className="rounded-lg border bg-white px-3 py-2 text-sm" onClick={() => setSelectedIds([...new Set([...selectedOrders, ...displayOrders.filter(order => sameEstimateClient([selectedOrders[0], order]))].map(order => order.id))].slice(0, 100))}>表示中の同じクライアントを選択</button>
          </div>
          <p className="text-xs text-slate-600">各依頼のチェック欄で選択できます。同じクライアントの依頼だけをまとめます。</p>
          <p className="break-words text-xs">{selectedOrders[0].clientName}：{selectedOrders.map(order => order.songTitle || "楽曲名未設定").join(" / ")}</p>
        </div>
      )}
      {archived && <p className="text-sm text-slate-600">アーカイブ済みの依頼です。「復元」で通常の一覧へ戻せます。売上集計からは除外されません。</p>}
      {lastArchived && <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border bg-white p-3 text-sm"><span>依頼をアーカイブしました。</span><button disabled={isSaving} onClick={() => void undoArchive()} className="underline font-bold text-orange-700 p-2">アーカイブを取り消す</button></div>}
      <OrderListFilters
        filters={{ ...initialFilters, service: serviceFilter, q: searchQuery, sort: sortOrder }}
        customer={customer}
        tests={tests}
        archived={archived}
        expanded={filtersExpanded}
        onToggle={onToggleFilters}
        onSearch={setSearchQuery}
        onApply={changeFilters}
      />
      {/* メインタブとサマリー */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <nav className="flex flex-wrap gap-x-4 border-b border-slate-200 px-1 w-full sm:w-auto" aria-label="依頼ステータス">
          <button
            aria-pressed={activeTab === (archived ? "ALL" : "IN_PROGRESS")}
            onClick={() => changeFilters({ status: "ALL", due: "ALL" })}
            className={`whitespace-nowrap pb-3 px-1 border-b-2 font-bold text-sm transition-colors duration-200 ${
              activeTab === (archived ? "ALL" : "IN_PROGRESS")
                ? "border-orange-500 text-orange-600"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            }`}
          >
            {archived ? `すべて（${baseFilteredOrders.length}）` : `進行中（${inProgressCount}）`}
          </button>
          <button
            aria-pressed={activeTab === "COMPLETED"}
            onClick={() => changeFilters({ status: "COMPLETED", due: "ALL" })}
            className={`whitespace-nowrap pb-3 px-1 border-b-2 font-bold text-sm transition-colors duration-200 ${
              activeTab === "COMPLETED"
                ? "border-green-500 text-green-600"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            }`}
          >
            納品済み（{completedCount}）
          </button>
          <button
            aria-pressed={activeTab === "CANCELED"}
            onClick={() => changeFilters({ status: "CANCELED", due: "ALL" })}
            className={`whitespace-nowrap pb-3 px-1 border-b-2 font-bold text-sm transition-colors duration-200 ${
              activeTab === "CANCELED"
                ? "border-slate-800 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300"
            }`}
          >
            キャンセル（{canceledCount}）
          </button>
        </nav>

        {/* リピート率表示 */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 px-1 sm:px-0 text-sm">
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold">リピート率 (人数)</span>
            <span className="text-indigo-600 font-bold text-base bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">{repeatRate}%</span>
            <span className="text-slate-400 text-xs font-medium">({repeaterClientsCount}名 / 全{totalClientsCount}名)</span>
          </div>
          <div className="hidden sm:block text-slate-300">|</div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500 font-bold">リピート率 (件数)</span>
            <span className="text-teal-600 font-bold text-base bg-teal-50 px-2 py-0.5 rounded border border-teal-200">{orderRepeatRate}%</span>
            <span className="text-slate-400 text-xs font-medium">({repeatedOrdersCount}件 / 全{totalValidOrdersCount}件)</span>
          </div>
        </div>
      </div>

      {/* リスト表示 */}
      <div className="bg-slate-50 md:bg-white md:rounded-xl md:shadow-sm border-t border-b md:border border-slate-200 overflow-visible animate-in fade-in duration-300 -mx-4 md:mx-0 p-4 xl:p-0">

        {/* 一覧表に十分な幅がない画面ではカードで表示 */}
        <div className="xl:hidden flex flex-col gap-3">
          {displayOrders.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 bg-white rounded-xl border border-slate-200 shadow-sm">
              該当する依頼データはありません。
            </div>
          ) : (
            displayOrders.map((order) => (
              <div
                key={order.id}
                onClick={() => router.push(detailHref(order.id))}
                className="p-4 bg-white rounded-xl shadow-sm border border-slate-200 hover:border-orange-300 hover:shadow-md transition-all cursor-pointer group text-sm relative"
              >
                <div className="flex justify-between items-start mb-3">
                  {estimateCheckbox(order)}
                  <div className="relative overflow-visible">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingStatusId(editingStatusId === order.id ? null : order.id);
                      }}
                      className={`flex items-center gap-1 w-max px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer hover:opacity-80 transition-opacity ${
                        order.status === 'PENDING' ? 'bg-orange-50 text-orange-600 border-orange-200' :
                        order.status === 'ESTIMATING' ? 'bg-amber-50 text-amber-600 border-amber-200' :
                        order.status === 'WAITING_PAYMENT' ? 'bg-sky-50 text-sky-600 border-sky-200' :
                        order.status === 'WORKING' ? 'bg-blue-50 text-blue-600 border-blue-200' :
                        order.status === 'COMPLETED' ? 'bg-green-50 text-green-600 border-green-200' :
                        (order.status === 'CANCELED' || order.status === 'CANCELLED') ? 'bg-slate-100 text-slate-600 border-slate-200' :
                        'bg-slate-50 text-slate-500 border-slate-200'
                      }`}
                    >
                      {STATUS_LABELS[order.status] || order.status}
                      <ChevronDown className="w-3.5 h-3.5 opacity-50" />
                    </div>
                    {/* ステータス変更ポップアップ */}
                    {editingStatusId === order.id && (
                      <div
                        ref={dropdownRef}
                        className="absolute z-50 mt-1 left-0 w-44 bg-white rounded-lg shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                      >
                        <div className="py-1">
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt.value} disabled={isSaving}
                              onClick={(e) => handleStatusChange(order.id, opt.value, e)}
                              className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center"
                            >
                              <span className={`px-2 py-1 rounded-md text-xs font-bold inline-block border ${opt.colorClass}`}>
                                {opt.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="text-slate-500 text-xs text-right shrink-0">
                    {new Date(order.createdAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}
                  </div>
                </div>

                <div className="mb-2">
                  <OrderIdentity order={order} detailHref={detailHref(order.id)} />
                </div>

                <div className="flex flex-col gap-2 mt-4 pt-4 border-t border-slate-100">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 font-bold">顧客種別</span>
                    <button disabled={isSaving} onClick={(e) => void toggleRepeater(order.id, order.isRepeater, e)} className="hover:opacity-80 transition-opacity">
                      {order.isRepeater ? (
                        <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-200 px-2 py-0.5 rounded font-bold whitespace-nowrap cursor-pointer">リピーター</span>
                      ) : (
                        <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold whitespace-nowrap cursor-pointer">新規</span>
                      )}
                    </button>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="mr-2 shrink-0 text-slate-500 font-bold">プラン名</span>
                    <span className="bg-slate-50 px-2 py-1 rounded border border-slate-100 text-slate-600 font-medium text-right wrap-anywhere">
                      {order.planId || (order.serviceType === "MIX" ? "MIX・マスタリング" : order.serviceType === "ORIGINAL" ? "オリジナル楽曲制作" : order.serviceType === "GUIDE" ? "ボーカルガイド" : "法人のお問い合わせ")}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 font-bold">納期</span>
                    <div role="button" tabIndex={0} aria-label="正式納期を編集" onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.click(); } }} onClick={(e) => startEditing(order.id, 'deadline', order.formalDeadline, e)} className="cursor-pointer hover:bg-slate-50 px-2 py-1 -mr-2 rounded transition-colors text-right">
                      {editingField?.orderId === order.id && editingField?.field === 'deadline' ? (
                        <><input aria-label="納期" disabled={isSaving}
                          type="date"
                          autoFocus
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}

                          onKeyDown={editKeys}
                          onClick={e => {
                            e.stopPropagation();
                            try {
                              if ('showPicker' in HTMLInputElement.prototype) {
                                (e.target as HTMLInputElement).showPicker();
                              }
                            } catch {}
                          }}
                          className="border border-slate-300 rounded px-1.5 py-0.5 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 text-right w-32"
                         />{editActions()}</>
                      ) : (
                        <span className="text-slate-700 underline decoration-slate-300 decoration-dashed underline-offset-4">{order.formalDeadline || <span className="text-slate-600 font-normal">未設定{order.deadline && <span className="block wrap-anywhere text-xs">旧登録 {order.deadline}</span>}</span>}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <span className="shrink-0 pt-1 text-slate-500 font-bold">見積もり</span>
                    {renderQuote(order)}
                  </div>

                  {(archived || activeTab === "CANCELED") && (
                    <div className="flex justify-end mt-4 pt-3 border-t border-slate-100">
                      <button
                        disabled={isSaving} onClick={(e) => void handleArchive(order.id, e)}
                        aria-label={archived ? "依頼を復元" : "依頼をアーカイブ"}
                        className="flex items-center gap-1 text-xs font-bold text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {archived ? "復元する" : "アーカイブする"}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden xl:block">
          <table className="w-full table-fixed text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="w-12"><span className="sr-only">見積書に選択</span></th>
                <th className="w-28 py-3 px-4 pl-5">ステータス</th>
                <th className="w-24 py-3 px-4">ご依頼日</th>
                <th className="w-28 py-3 px-4">顧客種別</th>
                <th className="py-3 px-4">曲名・依頼者</th>
                <th className="w-[16%] py-3 px-4">プラン名</th>
                <th className="w-40 py-3 px-4">納期</th>
                <th className="w-36 py-3 px-4 text-right">見積もり</th>
                {(archived || activeTab === "CANCELED") && <th className="w-11 py-3"></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayOrders.length === 0 ? (
                <tr>
                  <td colSpan={(archived || activeTab === "CANCELED") ? 9 : 8} className="p-8 text-center text-sm text-slate-500">
                    該当する依頼データはありません。
                  </td>
                </tr>
              ) : (
                displayOrders.map((order) => (
                  <tr
                    key={order.id}
                    onClick={() => router.push(detailHref(order.id))}
                    className="hover:bg-orange-50/50 transition-colors cursor-pointer group text-sm relative"
                  >
                    <td className="px-1">{estimateCheckbox(order)}</td>
                    <td className="py-3 px-4 pl-5 relative overflow-visible">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingStatusId(editingStatusId === order.id ? null : order.id);
                        }}
                        className={`flex items-center gap-1 w-max px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer hover:opacity-80 transition-opacity ${
                          order.status === 'PENDING' ? 'bg-orange-50 text-orange-600 border-orange-200' :
                          order.status === 'ESTIMATING' ? 'bg-amber-50 text-amber-600 border-amber-200' :
                          order.status === 'WAITING_PAYMENT' ? 'bg-sky-50 text-sky-600 border-sky-200' :
                          order.status === 'WORKING' ? 'bg-blue-50 text-blue-600 border-blue-200' :
                          order.status === 'COMPLETED' ? 'bg-green-50 text-green-600 border-green-200' :
                          (order.status === 'CANCELED' || order.status === 'CANCELLED') ? 'bg-slate-100 text-slate-600 border-slate-200' :
                          'bg-slate-50 text-slate-500 border-slate-200'
                        }`}
                      >
                        {STATUS_LABELS[order.status] || order.status}
                        <ChevronDown className="w-3 h-3 opacity-50" />
                      </div>

                      {/* ステータス変更ポップアップ */}
                      {editingStatusId === order.id && (
                        <div
                          ref={dropdownRef}
                          className="absolute z-50 mt-1 left-4 w-40 bg-white rounded-lg shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-100"
                        >
                          <div className="py-1">
                            {STATUS_OPTIONS.map((opt) => (
                              <button
                                key={opt.value} disabled={isSaving}
                                onClick={(e) => handleStatusChange(order.id, opt.value, e)}
                                className="w-full text-left px-4 py-2 hover:bg-slate-50 transition-colors flex items-center"
                              >
                                <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold inline-block border ${opt.colorClass}`}>
                                  {opt.label}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-xs">
                      {new Date(order.createdAt).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" })}
                    </td>
                    <td className="py-3 px-4">
                      <button disabled={isSaving} onClick={(e) => void toggleRepeater(order.id, order.isRepeater, e)} className="hover:opacity-80 transition-opacity">
                        {order.isRepeater ? (
                          <span className="text-[10px] bg-indigo-50 text-indigo-600 border border-indigo-200 px-2 py-0.5 rounded font-bold whitespace-nowrap cursor-pointer">リピーター</span>
                        ) : (
                          <span className="text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded font-bold whitespace-nowrap cursor-pointer">新規</span>
                        )}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <OrderIdentity order={order} detailHref={detailHref(order.id)} />
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs font-medium wrap-anywhere">
                      {order.planId || (order.serviceType === "MIX" ? "MIX・マスタリング" : order.serviceType === "ORIGINAL" ? "オリジナル楽曲制作" : order.serviceType === "GUIDE" ? "ボーカルガイド" : "法人のお問い合わせ")}
                    </td>
                    <td role="button" tabIndex={0} aria-label="正式納期を編集" onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); e.currentTarget.click(); } }} className="py-3 px-4 text-slate-700 text-xs cursor-text" onClick={(e) => startEditing(order.id, 'deadline', order.formalDeadline, e)}>
                      {editingField?.orderId === order.id && editingField?.field === 'deadline' ? (
                        <><input aria-label="納期" disabled={isSaving}
                          type="date"
                          autoFocus
                          value={editValue}
                          onChange={e => setEditValue(e.target.value)}

                          onKeyDown={editKeys}
                          onClick={e => {
                            e.stopPropagation();
                            try {
                              if ('showPicker' in HTMLInputElement.prototype) {
                                (e.target as HTMLInputElement).showPicker();
                              }
                            } catch {}
                          }}
                          className="border border-slate-300 rounded px-1.5 py-0.5 outline-none focus:ring-2 focus:ring-orange-500 focus:border-orange-500 w-32 text-slate-900"
                         />{editActions()}</>
                      ) : (
                        <span className="hover:bg-slate-100 p-1 rounded transition-colors -ml-1 border border-transparent hover:border-slate-200 border-dashed">{order.deadline || <span className="text-slate-400">未定</span>}</span>
                      )}
                    </td>
                    <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">{renderQuote(order)}</td>
                    {(archived || activeTab === "CANCELED") && (
                      <td className="py-3 text-center">
                        <button
                          disabled={isSaving} onClick={(e) => void handleArchive(order.id, e)}
                          className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-1.5 rounded-md transition-colors"
                          title={archived ? "復元する" : "アーカイブする"} aria-label={archived ? "依頼を復元" : "依頼をアーカイブ"}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
