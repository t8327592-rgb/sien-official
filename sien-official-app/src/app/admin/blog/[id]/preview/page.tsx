import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogArticle } from "@/components/blog/BlogArticle";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { blogMarkdown } from "@/lib/blog-blocks";
import { getBlogEditor } from "@/lib/blog-editor-store";
import { getRelatedPosts } from "@/lib/data/cms";

export const dynamic = "force-dynamic";
export const metadata = { title: "記事プレビュー | Sien-Official", robots: { index: false, follow: false } };

export default async function BlogPreviewPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ device?: string }>;
}) {
  await requireAdminPage();
  const [{ id }, { device }] = await Promise.all([params, searchParams]);
  const editor = await getBlogEditor(id);
  if (!editor) notFound();
  const { post, document, hasDraft } = editor;
  const base = `/admin/blog/${encodeURIComponent(id)}`;
  const mobile = device === "mobile";
  const category = document.category || null;
  const relatedPosts = await getRelatedPosts(category, id, 3);

  return (
    <div className="mx-auto max-w-[1100px] space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-bold text-stone-900">記事プレビュー</h1>
          <p className="mt-1 text-sm text-stone-600">{hasDraft || !post.published ? "保存済みの下書きを表示しています。" : "現在の公開版を表示しています。"}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <nav aria-label="プレビュー表示幅" className="flex gap-1 rounded-lg bg-stone-100 p-1">
            {[{ label: "PC", query: "", selected: !mobile }, { label: "スマートフォン", query: "?device=mobile", selected: mobile }].map(option => (
              <Link key={option.label} href={`${base}/preview${option.query}`} scroll={false} aria-current={option.selected ? "page" : undefined}
                className={`rounded-md px-3 py-2 text-sm font-bold ${option.selected ? "bg-orange-800 text-white" : "text-stone-700"}`}>
                {option.label}
              </Link>
            ))}
          </nav>
          <Link href={base} className="px-2 py-2 text-sm font-semibold text-orange-800 underline underline-offset-4">編集に戻る</Link>
        </div>
      </header>
      <div role="region" aria-label={mobile ? "スマートフォンのプレビュー" : "PCのプレビュー"} tabIndex={mobile ? undefined : 0}
        className={`mx-auto overflow-x-auto rounded-xl border border-stone-200 ${mobile ? "max-w-[390px]" : ""}`}>
        <div className={mobile ? "" : "min-w-[780px]"}>
          <BlogArticle post={{
            title: document.title || "無題の記事",
            category,
            imageUrl: document.imageUrl,
            createdAt: post.createdAt,
            content: blogMarkdown(document.blocks),
          }} relatedPosts={relatedPosts} />
        </div>
      </div>
    </div>
  );
}
