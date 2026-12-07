"use client";

import { useId, useRef, useState, type ChangeEvent } from "react";
import Image from "next/image";
import { BlogDiagram } from "@/components/blog/BlogDiagram";
import { blogDiagrams, isBlogDiagramPreset } from "@/lib/blog-diagrams";
import { MAX_BLOG_CONTENT, MAX_BLOG_IMAGE_BYTES, type BlogBlock } from "@/lib/blog-blocks";

export const fieldClass = "w-full min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm";
export const actionClass = "inline-flex min-h-9 items-center rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-45";

export function BlogImageField({ value, onChange, uploadChange }: {
  value: string; onChange: (url: string) => void; uploadChange: (delta: number) => void;
}) {
  const id = useId();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    if (file.size > MAX_BLOG_IMAGE_BYTES) { setError("画像は4MB以下にしてください。"); return; }
    setPending(true);
    uploadChange(1);
    try {
      const response = await fetch("/api/admin/blog/images", { method: "POST", body: file, headers: { "Content-Type": file.type } });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || typeof result.url !== "string") throw new Error(result.error || "画像をアップロードできませんでした。");
      onChange(result.url);
    } catch (error) {
      setError(error instanceof Error ? error.message : "画像をアップロードできませんでした。");
    } finally {
      setPending(false);
      uploadChange(-1);
    }
  }
  const showImage = /^\/(?!\/)|^https:\/\/|^data:image\/(jpeg|png|webp);base64,/.test(value);
  return (
    <div className="min-w-0 space-y-2">
      <label className="block space-y-1 text-sm font-medium" htmlFor={id}>画像URL
        {value.startsWith("data:") ? (
          <input id={id} value="保存済みの画像" readOnly className={fieldClass} />
        ) : (
          <input id={id} value={value} maxLength={2000} onChange={event => onChange(event.target.value)} disabled={pending} placeholder="https://… または /images/…" className={fieldClass} />
        )}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <label className={`${actionClass} cursor-pointer focus-within:ring-2 focus-within:ring-orange-700 ${pending ? "opacity-50" : ""}`}>
          {pending ? "アップロード中…" : "画像ファイルを選ぶ"}
          <input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={upload} className="sr-only" />
        </label>
        {value && <button type="button" className={actionClass} disabled={pending} onClick={() => { onChange(""); setError(""); }}>画像を外す</button>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {showImage && <Image src={value} alt="" width={320} height={180} unoptimized className="max-h-36 w-auto max-w-full rounded-md border border-stone-200 object-contain" />}
    </div>
  );
}

function Paragraph({ value, change }: { value: string; change: (value: string) => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  function insert(kind: "bold" | "link") {
    const field = input.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selected = value.slice(start, end);
    const label = selected || (kind === "bold" ? "強調する文字" : "リンクの文字");
    const markup = kind === "bold" ? `**${label}**` : `[${label}](https://)`;
    const next = value.slice(0, start) + markup + value.slice(end);
    if (next.length > MAX_BLOG_CONTENT) return;
    change(next);
    requestAnimationFrame(() => {
      field.focus();
      const from = kind === "link" ? start + label.length + 3 : start + 2;
      field.setSelectionRange(from, from + (kind === "link" ? "https://".length : label.length));
    });
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2" aria-label="本文の書式" role="group">
        <button type="button" className={actionClass} onClick={() => insert("bold")}>太字</button>
        <button type="button" className={actionClass} onClick={() => insert("link")}>本文内リンク</button>
      </div>
      <label className="block space-y-1 text-sm font-medium">文章
        <textarea ref={input} rows={4} value={value} maxLength={MAX_BLOG_CONTENT} onChange={e => change(e.target.value)} className={fieldClass} />
      </label>
    </div>
  );
}

function TableFields({ rows, change }: { rows: string[][]; change: (rows: string[][]) => void }) {
  const columns = rows[0].length;
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap gap-2">
        <button type="button" className={actionClass} disabled={columns >= 8} onClick={() => change(rows.map(row => [...row, ""]))}>列を追加</button>
        <button type="button" className={actionClass} disabled={columns <= 2} onClick={() => change(rows.map(row => row.slice(0, -1)))}>末尾の列を削除</button>
        <button type="button" className={actionClass} disabled={rows.length >= 26} onClick={() => change([...rows, Array<string>(columns).fill("")])}>行を追加</button>
      </div>
      <div role="region" aria-label="表の入力欄" tabIndex={0} className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-1">
          <thead><tr>{rows[0].map((cell, column) => <th key={column} className="min-w-28 text-left"><input aria-label={`表の見出し ${column + 1}`} value={cell} maxLength={500} onChange={e => change(rows.map((row, r) => r === 0 ? row.map((old, c) => c === column ? e.target.value : old) : row))} className={fieldClass} /></th>)}<th aria-label="行の操作" /></tr></thead>
          <tbody>{rows.slice(1).map((row, index) => (
            <tr key={index}>
              {row.map((cell, column) => (
                <td key={column} className="min-w-28"><input aria-label={`${index + 1}行目 ${column + 1}列目`} value={cell} maxLength={500} onChange={e => change(rows.map((oldRow, r) => r === index + 1 ? oldRow.map((old, c) => c === column ? e.target.value : old) : oldRow))} className={fieldClass} /></td>
              ))}
              <td className="whitespace-nowrap"><button type="button" className={actionClass} disabled={rows.length <= 2} aria-label={`${index + 1}行目を削除`} onClick={() => change(rows.filter((_, i) => i !== index + 1))}>削除</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

export function BlogBlockFields({ block, change, uploadChange }: {
  block: BlogBlock; change: (patch: Partial<BlogBlock>) => void; uploadChange: (delta: number) => void;
}) {
  function input(label: string, value: string, limit: number, set: (value: string) => void) {
    return <label className="block space-y-1 text-sm font-medium">{label}<input value={value} maxLength={limit} onChange={e => set(e.target.value)} className={fieldClass} /></label>;
  }
  function textarea(label: string, value: string, limit: number, set: (value: string) => void, rows = 4) {
    return <label className="block space-y-1 text-sm font-medium">{label}<textarea value={value} maxLength={limit} rows={rows} onChange={e => set(e.target.value)} className={fieldClass} /></label>;
  }
  switch (block.type) {
    case "heading": return <>
      <label className="block max-w-52 space-y-1 text-sm font-medium">見出しの階層
        <select value={block.level} className={fieldClass} onChange={e => change({ level: Number(e.target.value) as 2 | 3 | 4 })}>
          <option value={2}>大見出し</option><option value={3}>中見出し</option><option value={4}>小見出し</option>
        </select>
      </label>
      {input("見出しの文字", block.text, 300, value => change({ text: value }))}
    </>;
    case "paragraph": return <Paragraph value={block.text} change={text => change({ text })} />;
    case "markdown": return textarea("Markdown本文", block.text, MAX_BLOG_CONTENT, text => change({ text }), 14);
    case "image": return <>
      <BlogImageField value={block.src} onChange={src => change({ src })} uploadChange={uploadChange} />
      {input("画像の代替テキスト", block.alt, 500, alt => change({ alt }))}
      {input("キャプション", block.caption, 1000, caption => change({ caption }))}
    </>;
    case "diagram": return <>
      <label className="block space-y-1 text-sm font-medium">図解テンプレート
        <select value={block.preset} className={fieldClass} onChange={e => {
          if (isBlogDiagramPreset(e.target.value)) change({ preset: e.target.value });
        }}>
          {Object.entries(blogDiagrams).map(([key, diagram]) => <option key={key} value={key}>{diagram.title}</option>)}
        </select>
      </label>
      {input("図解の代替テキスト", block.description, 500, description => change({ description }))}
      {input("キャプション", block.caption, 1000, caption => change({ caption }))}
      <BlogDiagram preset={block.preset} description={block.description}>
        {block.caption && <figcaption>{block.caption}</figcaption>}
      </BlogDiagram>
    </>;
    case "list": return <>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={block.ordered} onChange={e => change({ ordered: e.target.checked })} />番号付きリスト</label>
      {textarea("項目（1行に1項目）", block.items.join("\n"), 15000, items => change({ items: items.split("\n") }))}
    </>;
    case "table": return <TableFields rows={block.rows} change={rows => change({ rows })} />;
    case "link":
    case "button": return <>{input("表示テキスト", block.label, 200, label => change({ label }))}{input("リンク先", block.href, 2000, href => change({ href }))}</>;
    case "callout": return <>
      <label className="block max-w-52 space-y-1 text-sm font-medium">ボックスの種類
        <select value={block.tone} className={fieldClass} onChange={e => change({ tone: e.target.value as typeof block.tone })}>
          <option value="NOTE">補足</option><option value="WARNING">注意</option><option value="IMPORTANT">重要ポイント</option>
        </select>
      </label>
      {textarea("ボックスの本文", block.text, 15000, text => change({ text }))}
    </>;
    case "faq": return <>{input("質問", block.question, 300, question => change({ question }))}{textarea("回答", block.answer, 8000, answer => change({ answer }))}</>;
    case "divider": return <hr className="my-1 border-stone-300" />;
    case "toc": return <p className="text-sm text-stone-600">大見出しと中見出しから目次を自動で作成します。</p>;
  }
}
