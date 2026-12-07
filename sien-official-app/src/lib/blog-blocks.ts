import type { BlogDiagramPreset } from "@/lib/blog-diagrams";

export type AlertTone = "NOTE" | "IMPORTANT" | "WARNING";

type Block =
  | { type: "heading"; level: 2 | 3 | 4; text: string }
  | { type: "paragraph" | "markdown"; text: string }
  | { type: "image"; src: string; alt: string; caption: string }
  | { type: "diagram"; preset: BlogDiagramPreset; description: string; caption: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "table"; rows: string[][] }
  | { type: "link" | "button"; label: string; href: string }
  | { type: "callout"; tone: AlertTone; text: string }
  | { type: "faq"; question: string; answer: string }
  | { type: "divider" | "toc" };

export type BlogBlock = Block & { id: string };
export type BlockType = BlogBlock["type"];
export type BlogDocument = { format: 1; title: string; category: string; imageUrl: string | null; blocks: BlogBlock[] };

export const MAX_BLOG_BLOCKS = 200;
export const MAX_BLOG_CONTENT = 150000;
export const MAX_BLOG_IMAGE_BYTES = 4 * 1024 * 1024;
export const BLOG_MEDIA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const blogMediaPath = (id: string) => `/blog/media/${id}`;

export const blockLabels: Record<BlockType, string> = {
  heading: "見出し", paragraph: "本文", image: "画像・図解", diagram: "図解テンプレート", list: "箇条書き", table: "表",
  link: "リンク", button: "ボタン", callout: "注意・補足・重要", divider: "区切り線", toc: "目次",
  faq: "よくある質問", markdown: "Markdown",
};

export function emptyBlock(type: BlockType, id: string): BlogBlock {
  switch (type) {
    case "heading": return { id, type, level: 2, text: "" };
    case "paragraph":
    case "markdown": return { id, type, text: "" };
    case "image": return { id, type, src: "", alt: "", caption: "" };
    case "diagram": return { id, type, preset: "split-tracks", description: "", caption: "" };
    case "list": return { id, type, ordered: false, items: [""] };
    case "table": return { id, type, rows: [["", ""], ["", ""]] };
    case "link":
    case "button": return { id, type, label: "", href: "" };
    case "callout": return { id, type, tone: "NOTE", text: "" };
    case "faq": return { id, type, question: "", answer: "" };
    case "divider":
    case "toc": return { id, type };
  }
}

const escapeHtml = (text: string) => text
  .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
const line = (text: string) => text.trim().replace(/\s*[\r\n]+\s*/g, " ");
const plain = (text: string) => line(text).replace(/[\\`*_[\]<>#|~&]/g, "\\$&");

export function blogMarkdown(blocks: BlogBlock[]) {
  // Existing Markdown stays byte-for-byte identical until an editor changes it.
  if (blocks.length === 1 && blocks[0].type === "markdown") return blocks[0].text;
  const body = blocks.map(block => {
    switch (block.type) {
      case "heading": return block.text.trim() ? `${"#".repeat(block.level)} ${plain(block.text)}` : "";
      case "markdown":
      case "paragraph": return block.text;
      case "image": return block.src ? `<figure><img src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt)}">${block.caption.trim() ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ""}</figure>` : "";
      case "diagram": return `<figure data-blog-diagram="${escapeHtml(block.preset)}" data-blog-description="${escapeHtml(block.description)}">${block.caption.trim() ? `<figcaption>${escapeHtml(block.caption)}</figcaption>` : ""}</figure>`;
      case "list": return block.items.filter(item => item.trim()).map((item, index) => `${block.ordered ? `${index + 1}.` : "-"} ${plain(item)}`).join("\n");
      case "table": {
        if (!block.rows.some(row => row.some(cell => cell.trim()))) return "";
        const [head, ...rows] = block.rows;
        return [head.map(plain), head.map(() => "---"), ...rows.map(row => row.map(plain))]
          .map(row => `| ${row.join(" | ")} |`).join("\n");
      }
      case "link":
      case "button": return block.href && block.label.trim()
        ? `<p><a${block.type === "button" ? ' class="blog-button"' : ""} href="${escapeHtml(block.href)}">${escapeHtml(line(block.label))}</a></p>` : "";
      case "callout": return block.text.trim()
        ? `> [!${block.tone}]\n${block.text.split(/\r?\n/).map(text => `> ${text}`).join("\n")}` : "";
      case "faq": return block.question.trim() && block.answer.trim()
        ? `<details><summary>${escapeHtml(line(block.question))}</summary><p>${escapeHtml(block.answer).replace(/\r?\n/g, "<br>")}</p></details>` : "";
      case "divider": return "---";
      case "toc": return "<blogtoc></blogtoc>";
    }
  }).filter(Boolean).join("\n\n");
  return blocks.some(block => block.type === "toc" || block.type === "markdown")
    ? body : `<blogtocoff></blogtocoff>\n\n${body}`;
}

export function draftFromPost(post: { title: string; category: string | null; imageUrl: string | null; content: string }, publishedBlocks?: BlogBlock[]): BlogDocument {
  return {
    format: 1,
    title: post.title,
    category: post.category ?? "",
    imageUrl: post.imageUrl,
    blocks: publishedBlocks ?? [{ id: "legacy-markdown", type: "markdown", text: post.content }],
  };
}
