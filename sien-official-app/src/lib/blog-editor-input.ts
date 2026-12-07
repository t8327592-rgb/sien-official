import { ApiError } from "@/lib/api-input";
import { adminText } from "@/lib/admin-content-input";
import { BLOG_MEDIA_ID, blogMarkdown, MAX_BLOG_BLOCKS, MAX_BLOG_CONTENT, type BlogBlock, type BlogDocument } from "@/lib/blog-blocks";
import { isBlogDiagramPreset } from "@/lib/blog-diagrams";

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ApiError(400, "記事データを確認してください。");
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || value.includes("\0") || value.length > max) throw new ApiError(400, `${label}を確認してください。`);
  return value;
}

function url(value: unknown, image = false) {
  const label = image ? "画像URL" : "リンク先";
  const input = adminText(value, label, 2000);
  if (!input) return "";
  if (!/[\s\\\u0000-\u001f]/.test(input)) {
    if (/^\/(?!\/)/.test(input) || (!image && /^#[^#]+$/.test(input))) return input;
    try {
      const parsed = new URL(input);
      if ((parsed.protocol === "https:" || (!image && parsed.protocol === "http:")) && !parsed.username && !parsed.password) return parsed.href;
    } catch { /* Report the original field below. */ }
  }
  throw new ApiError(400, `${label}には有効なURLまたはサイト内のパスを入力してください。`);
}

function block(value: unknown): BlogBlock {
  const data = object(value);
  const id = adminText(data.id, "ブロックID", 80, true);
  if (!/^[a-z0-9-]+$/i.test(id)) throw new ApiError(400, "ブロックを確認してください。");
  const type = data.type;
  switch (type) {
    case "heading":
      if (data.level !== 2 && data.level !== 3 && data.level !== 4) throw new ApiError(400, "見出しの階層を確認してください。");
      return { id, type, level: data.level, text: text(data.text, "見出し", 300) };
    case "paragraph":
    case "markdown":
      return { id, type, text: text(data.text, "本文", MAX_BLOG_CONTENT) };
    case "image":
      return { id, type, src: url(data.src, true), alt: text(data.alt, "代替テキスト", 500), caption: text(data.caption, "キャプション", 1000) };
    case "diagram":
      if (!isBlogDiagramPreset(data.preset)) throw new ApiError(400, "図解テンプレートを確認してください。");
      return { id, type, preset: data.preset, description: text(data.description, "図解の代替テキスト", 500), caption: text(data.caption, "キャプション", 1000) };
    case "list":
      if (!Array.isArray(data.items) || data.items.length > 100 || typeof data.ordered !== "boolean") throw new ApiError(400, "箇条書きを確認してください。");
      return { id, type, ordered: data.ordered, items: data.items.map(item => text(item, "箇条書き", 2000)) };
    case "table": {
      if (!Array.isArray(data.rows) || data.rows.length < 2 || data.rows.length > 26) throw new ApiError(400, "表の行数を確認してください。");
      const columns = Array.isArray(data.rows[0]) ? data.rows[0].length : 0;
      if (columns < 2 || columns > 8) throw new ApiError(400, "表の列数を確認してください。");
      return { id, type, rows: data.rows.map(row => {
        if (!Array.isArray(row) || row.length !== columns) throw new ApiError(400, "表の列数を揃えてください。");
        return row.map(cell => text(cell, "表のセル", 500));
      }) };
    }
    case "link":
    case "button":
      return { id, type, label: text(data.label, "リンクの表示テキスト", 200), href: url(data.href) };
    case "callout":
      if (data.tone !== "NOTE" && data.tone !== "IMPORTANT" && data.tone !== "WARNING") throw new ApiError(400, "ボックスの種類を確認してください。");
      return { id, type, tone: data.tone, text: text(data.text, "ボックスの本文", 15000) };
    case "faq":
      return { id, type, question: text(data.question, "質問", 300), answer: text(data.answer, "回答", 8000) };
    case "divider":
    case "toc":
      return { id, type };
    default:
      throw new ApiError(400, "記事に対応していないブロックが含まれています。");
  }
}

export function readBlogBlocks(value: unknown): BlogBlock[] {
  if (!Array.isArray(value) || value.length > MAX_BLOG_BLOCKS) throw new ApiError(400, `ブロックは${MAX_BLOG_BLOCKS}個までです。`);
  const blocks = value.map(block);
  if (new Set(blocks.map(item => item.id)).size !== blocks.length || blocks.filter(item => item.type === "toc").length > 1) {
    throw new ApiError(400, "重複したブロックがあります。目次は1つまで追加できます。");
  }
  return blocks;
}

export function readBlogDocument(value: unknown): BlogDocument {
  const data = object(value);
  if (data.format !== 1) throw new ApiError(400, "記事データの形式を確認してください。");
  const imageUrl = data.imageUrl === null || data.imageUrl === "" ? null : text(data.imageUrl, "アイキャッチ画像", 1500000);
  return {
    format: 1,
    title: adminText(data.title, "タイトル", 300),
    category: adminText(data.category, "カテゴリー", 200),
    imageUrl: imageUrl?.startsWith("data:") ? imageUrl : url(imageUrl, true) || null,
    blocks: readBlogBlocks(data.blocks),
  };
}

export function getBlogSaveContent(document: BlogDocument, publish: boolean) {
  const content = blogMarkdown(document.blocks);
  if (content.length > MAX_BLOG_CONTENT) throw new ApiError(400, "記事本文は15万文字以内にしてください。");
  if (publish) {
    if (!document.title) throw new ApiError(400, "公開するにはタイトルを入力してください。");
    for (const block of document.blocks) {
      if (block.type === "image" && !block.src) throw new ApiError(400, "画像ブロックに画像を設定してください。");
      if ((block.type === "button" || block.type === "link") && (!block.href || !block.label.trim())) {
        throw new ApiError(400, "リンク・ボタンの表示テキストとリンク先を入力してください。");
      }
      if (block.type === "faq" && (!block.question.trim() || !block.answer.trim())) throw new ApiError(400, "質問と回答を入力してください。");
    }
    if (!content.replace(/<blogtoc(?:off)?><\/blogtoc(?:off)?>|^---$/gm, "").trim()) throw new ApiError(400, "公開するには本文を入力してください。");
  }
  return content;
}

export function blogMediaIds(content: string, imageUrl: string | null) {
  const matches = `${content}\n${imageUrl ?? ""}`.matchAll(/\/blog\/media\/([0-9a-f-]+)(?![a-z0-9-])/g);
  return [...new Set(Array.from(matches, match => match[1]).filter(id => BLOG_MEDIA_ID.test(id)))];
}
