"use client";

import { Copy, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";

const action = "inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700 sm:min-h-8";
const copyNotice = { id: "order-detail-copy" };

export async function copyOrderText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("コピーしました", copyNotice);
  } catch {
    toast.error("コピーできませんでした。表示されているテキストを選択してコピーしてください。", copyNotice);
  }
}

export function OrderAssetLink({ label, url, context }: { label: string; url: string; context?: string }) {
  const href = url.trim();
  const canOpen = URL.canParse(href) && ["http:", "https:"].includes(new URL(href).protocol);
  const name = context ? `${context}の${label}` : label;

  return <div className="min-w-0 space-y-2">
    <span className="block min-w-0">
      <span className="block text-sm font-semibold leading-5 text-stone-900">{label}</span>
      <span className="block text-xs leading-5 wrap-anywhere text-stone-600">{href}</span>
    </span>
    <div className="flex flex-wrap gap-1.5">
      {canOpen && <a href={href} target="_blank" rel="noreferrer" aria-label={`${name}を開く`} className={action + " border border-orange-200 bg-orange-50 text-orange-900 hover:bg-orange-100"}>
        開く<ExternalLink className="hidden size-3.5 min-[360px]:block" aria-hidden="true" />
      </a>}
      <button type="button" aria-label={`${name}のURLをコピー`} onClick={() => void copyOrderText(url)} className={action + " border border-stone-200 text-stone-800 hover:bg-stone-100"}>
        <Copy className="hidden size-3.5 min-[360px]:block" aria-hidden="true" />コピー
      </button>
    </div>
  </div>;
}
