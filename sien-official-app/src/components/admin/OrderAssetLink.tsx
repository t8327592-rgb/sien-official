"use client";

import { Copy, ExternalLink } from "lucide-react";
import { toast } from "react-hot-toast";

export async function copyOrderText(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success("コピーしました");
  } catch {
    toast.error("コピーできませんでした。表示されているテキストを選択してコピーしてください。");
  }
}

export function OrderAssetLink({ label, url, context }: { label: string; url: string; context?: string }) {
  const href = url.trim();
  const canOpen = URL.canParse(href) && ["http:", "https:"].includes(new URL(href).protocol);
  const name = context ? `${context}の${label}` : label;

  return <div className="inline-flex max-w-full items-center rounded-lg border border-stone-200 bg-white text-sm">
    {canOpen ? <a href={href} target="_blank" rel="noreferrer" aria-label={`${name}を開く`} className="inline-flex min-h-11 items-center gap-1.5 rounded-l-lg px-2.5 font-semibold text-orange-800 hover:bg-orange-50">
      {label}<ExternalLink className="size-3.5" aria-hidden="true" />
    </a> : <span className="px-2.5 text-stone-700">{label}</span>}
    <button type="button" aria-label={`${name}のURLをコピー`} title="URLをコピー" onClick={() => void copyOrderText(url)} className="grid min-h-11 w-11 shrink-0 place-items-center rounded-r-lg border-l border-stone-200 text-stone-600 hover:bg-stone-100">
      <Copy className="size-4" aria-hidden="true" />
    </button>
  </div>;
}
