"use client";

import { useActionState, useState, type ReactNode } from "react";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import Link from "next/link";
import { blockLabels, emptyBlock, MAX_BLOG_BLOCKS, type BlockType, type BlogBlock, type BlogDocument } from "@/lib/blog-blocks";
import { actionClass, BlogBlockFields, BlogImageField, fieldClass } from "./BlogBlockFields";

type SaveAction = (previous: { error?: string }, form: FormData) => Promise<{ error?: string }>;
const primary = "inline-flex min-h-11 items-center justify-center rounded-lg bg-orange-800 px-4 py-2 text-sm font-bold text-white hover:bg-orange-900 disabled:opacity-45";

function SortableBlock({ block, index, children, controls }: { block: BlogBlock; index: number; children: ReactNode; controls: ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: block.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`min-w-0 rounded-xl border border-stone-200 bg-white ${isDragging ? "relative z-10 shadow-lg" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-xl border-b border-stone-200 bg-stone-50 p-2.5">
        <div className="flex items-center gap-2">
          <button type="button" className="flex size-9 touch-none cursor-grab items-center justify-center rounded-md text-stone-600 hover:bg-stone-200"
            {...attributes} {...listeners} aria-label={`ブロック${index + 1}をドラッグして移動`}>
            <GripVertical size={17} aria-hidden="true" />
          </button>
          <span className="text-sm font-bold text-stone-800">{index + 1}. {blockLabels[block.type]}</span>
        </div>
        <div className="flex flex-wrap gap-1.5">{controls}</div>
      </div>
      <div className="space-y-3 p-3 sm:p-4">{children}</div>
    </li>
  );
}

export function BlogEditor({ initial, saved, published, action }: {
  initial: BlogDocument; saved?: string; published: boolean; action: SaveAction;
}) {
  const [document, setDocument] = useState(initial);
  const [blockType, selectBlockType] = useState<BlockType>("paragraph");
  const [uploads, setUploads] = useState(0);
  const [state, formAction, isSaving] = useActionState(action, {});
  const [status, setStatus] = useState("");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const blocks = document.blocks;
  const hasToc = blocks.some(block => block.type === "toc");
  const busy = isSaving || uploads > 0;
  const updateUploads = (delta: number) => setUploads(count => count + delta);

  function changeBlocks(update: (blocks: BlogBlock[]) => BlogBlock[]) {
    setDocument(current => ({ ...current, blocks: update(current.blocks) }));
  }

  function addBlock() {
    if (blocks.length >= MAX_BLOG_BLOCKS || (blockType === "toc" && hasToc)) return;
    const block = emptyBlock(blockType, crypto.randomUUID());
    changeBlocks(current => [...current, block]);
    setStatus(`${blockLabels[block.type]}を追加しました。`);
    if (block.type === "toc") selectBlockType("paragraph");
  }

  function move(from: number, to: number) {
    if (from === to || from < 0 || to < 0 || to >= blocks.length) return;
    changeBlocks(current => arrayMove(current, from, to));
    setStatus(`ブロックを${to + 1}番目に移動しました。`);
  }

  function dragEnd({ active, over }: DragEndEvent) {
    if (over) move(blocks.findIndex(block => block.id === active.id), blocks.findIndex(block => block.id === over.id));
  }

  const message = status || (saved === "draft" ? "下書きを保存しました。" : saved === "publish" ? "記事を公開しました。" : saved === "unpublished" ? "記事の公開を停止しました。" : "");
  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="document" value={JSON.stringify(document)} />
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-3 sm:p-4">
        <button name="intent" value="draft" disabled={busy} className={`${actionClass} min-h-11`}>下書き保存</button>
        <button name="intent" value="preview" disabled={busy} className={`${actionClass} min-h-11`}>保存してプレビュー</button>
        <button name="intent" value="publish" disabled={busy} className={primary}>{published ? "公開版を更新" : "記事を公開"}</button>
        <Link href="/admin/blog" className="ml-auto inline-flex min-h-11 items-center text-sm font-semibold text-stone-700 underline underline-offset-4">記事一覧</Link>
      </div>
      {isSaving && <p role="status" className="text-sm text-stone-600">保存中…</p>}
      {state.error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-900">{state.error}</p>}
      {saved === "conflict" && <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">別の画面で記事が更新されたため、最新の内容を表示しています。</p>}
      <p aria-live="polite" className={message ? "text-sm text-stone-700" : "sr-only"}>{message}</p>

      <fieldset disabled={isSaving} className="min-w-0 space-y-4 rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
        <legend className="px-1 text-sm font-bold text-stone-800">記事設定</legend>
        <label className="block space-y-1 text-sm font-semibold">記事タイトル
          <input value={document.title} maxLength={300} onChange={e => { const title = e.target.value; setDocument(current => ({ ...current, title })); }} placeholder="記事のタイトル" className={fieldClass} />
        </label>
        <label className="block max-w-md space-y-1 text-sm font-semibold">カテゴリー
          <input value={document.category} maxLength={200} onChange={e => { const category = e.target.value; setDocument(current => ({ ...current, category })); }} placeholder="例：MIX利用ガイド" className={fieldClass} />
        </label>
        <div role="group" aria-label="アイキャッチ画像" className="space-y-2">
          <p className="text-sm font-semibold">アイキャッチ画像</p>
          <BlogImageField value={document.imageUrl ?? ""} onChange={imageUrl => setDocument(current => ({ ...current, imageUrl: imageUrl || null }))} uploadChange={updateUploads} />
        </div>
      </fieldset>

      <fieldset disabled={isSaving} className="min-w-0 space-y-3">
        <legend className="mb-2 text-lg font-bold text-stone-900">記事本文</legend>
        {blocks.some(block => block.type === "markdown") && (
          <p className="text-sm text-stone-600">Markdownブロックは既存の記法を使って編集できます。前後に別のブロックを追加できます。</p>
        )}
        <DndContext id="blog-editor-sort" collisionDetection={closestCenter} sensors={sensors} onDragEnd={dragEnd}>
          <SortableContext items={blocks.map(block => block.id)} strategy={verticalListSortingStrategy}>
            <ol className="space-y-3">
              {blocks.map((block, index) => (
                <SortableBlock key={block.id} block={block} index={index} controls={<>
                  <button type="button" aria-label={`ブロック${index + 1}を上へ`} onClick={() => move(index, index - 1)} disabled={index === 0} className={actionClass}><ArrowUp size={15} aria-hidden="true" /></button>
                  <button type="button" aria-label={`ブロック${index + 1}を下へ`} onClick={() => move(index, index + 1)} disabled={index === blocks.length - 1} className={actionClass}><ArrowDown size={15} aria-hidden="true" /></button>
                  <button type="button" aria-label={`ブロック${index + 1}を複製`} disabled={block.type === "toc" || blocks.length >= MAX_BLOG_BLOCKS} className={actionClass} onClick={() => {
                    const copy = { ...block, id: crypto.randomUUID() };
                    changeBlocks(current => [...current.slice(0, index + 1), copy, ...current.slice(index + 1)]);
                    setStatus(`ブロック${index + 1}を複製しました。`);
                  }}>複製</button>
                  <button type="button" aria-label={`ブロック${index + 1}を削除`} className={actionClass} onClick={() => {
                    changeBlocks(current => current.filter(item => item.id !== block.id));
                    setStatus(`ブロック${index + 1}を削除しました。`);
                  }}>削除</button>
                </>}>
                  <BlogBlockFields block={block} uploadChange={updateUploads}
                    change={update => {
                      changeBlocks(current => current.map(item => item.id === block.id ? { ...item, ...update } as BlogBlock : item));
                    }} />
                </SortableBlock>
              ))}
            </ol>
          </SortableContext>
        </DndContext>
        <div className="flex flex-wrap items-end gap-2 rounded-xl border border-dashed border-stone-300 bg-white p-3">
          <label className="block w-52 max-w-full space-y-1 text-sm font-semibold">ブロックの種類
            <select value={blockType} onChange={e => selectBlockType(e.target.value as BlockType)} className={fieldClass}>
              {Object.entries(blockLabels).map(([value, label]) => <option key={value} value={value} disabled={value === "toc" && hasToc}>{label}</option>)}
            </select>
          </label>
          <button type="button" onClick={addBlock} disabled={blocks.length >= MAX_BLOG_BLOCKS} className={actionClass}>ブロックを追加</button>
        </div>
      </fieldset>
    </form>
  );
}
