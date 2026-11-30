"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { BusinessRecord } from "@/lib/admin-types";
import { accountingParts } from "@/lib/admin-finance";

const dateString = (value: Date | string | null) => {
  if (!value) return "";
  const { year, month, day } = accountingParts(value);
  return [year, String(month).padStart(2, "0"), String(day).padStart(2, "0")].join("-");
};
const yen = (value: number | null) => value === null ? null : value.toLocaleString("ja-JP") + "円";
const card = "rounded-xl border border-stone-200 bg-white p-4 sm:p-5";
const input = "mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white p-2 text-base";

export function BusinessOrderIntake({ contact }: { contact: BusinessRecord }) {
  const fields = [
    ["会社名", contact.companyName], ["担当者", contact.contactName], ["メール", contact.email], ["問い合わせ種別", contact.inquiryType],
    ["ご予算", contact.budget], ["希望納期", contact.deadline], ["旧見積金額", yen(contact.estimatedPrice)],
    ["旧確定金額", yen(contact.finalPrice)], ["旧入金状況（参考）", contact.paymentStatus],
  ];
  return <section className={card}>
    <details>
      <summary className="min-h-11 cursor-pointer py-2 font-bold text-stone-900">法人の元のお問い合わせ</summary>
      <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
        {fields.filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[13px] text-stone-600">{label}</dt><dd className="mt-1 wrap-anywhere text-stone-900">{value}</dd></div>)}
        <div className="min-w-0 sm:col-span-2"><dt className="text-[13px] text-stone-600">お問い合わせ内容</dt><dd className="mt-1 leading-relaxed wrap-anywhere whitespace-pre-wrap text-stone-900">{contact.message}</dd></div>
      </dl>
    </details>
    {(contact.lastContactedAt || contact.history) && <div className="mt-3 space-y-2 border-t border-stone-100 pt-3 text-sm text-stone-700">
      <h3 className="font-bold text-stone-900">対応履歴</h3>
      {contact.lastContactedAt && <p>最終対応日 {dateString(contact.lastContactedAt)}</p>}
      {contact.history && <p className="leading-relaxed wrap-anywhere whitespace-pre-wrap">{contact.history}</p>}
    </div>}
  </section>;
}

export function BusinessOrderDetails({ contact, orderId }: { contact: BusinessRecord; orderId: string }) {
  const router = useRouter();
  const [values, setValues] = useState({
    billedAt: dateString(contact.billedAt), paymentDeadline: dateString(contact.paymentDeadline), lastContactedAt: dateString(contact.lastContactedAt),
    invoiceStatus: contact.invoiceStatus || "", isInvoiceCompliant: contact.isInvoiceCompliant, history: contact.history || "",
  });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/orders/" + encodeURIComponent(orderId) + "/business", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...values, updatedAt: contact.updatedAt }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error);
      setNotice("保存しました。");
      router.refresh();
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <section className={card}>
    <details>
      <summary className="min-h-11 cursor-pointer py-2 font-bold text-stone-900">法人の請求情報・対応履歴を編集</summary>
      <form className="mt-3 grid gap-4 sm:grid-cols-2" onSubmit={save}>
        {([["billedAt", "請求日"], ["paymentDeadline", "支払期限"], ["lastContactedAt", "最終対応日"]] as const).map(([field, label]) => <label key={field} className="min-w-0 text-sm">{label}<input type="date" className={input} value={values[field]} onChange={e => setValues({ ...values, [field]: e.target.value })} /></label>)}
        <label className="text-sm">請求書の状況<input className={input} maxLength={120} value={values.invoiceStatus} onChange={e => setValues({ ...values, invoiceStatus: e.target.value })} /></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={values.isInvoiceCompliant} onChange={e => setValues({ ...values, isInvoiceCompliant: e.target.checked })} />インボイス対応</label>
        <label className="text-sm sm:col-span-2">対応履歴・メモ<textarea className={input} rows={6} maxLength={20000} value={values.history} onChange={e => setValues({ ...values, history: e.target.value })} /></label>
        <div><button disabled={busy} className="min-h-11 rounded-lg bg-slate-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">法人情報を保存</button></div>
        {notice && <p role="status" className="text-sm">{notice}</p>}
      </form>
    </details>
  </section>;
}
