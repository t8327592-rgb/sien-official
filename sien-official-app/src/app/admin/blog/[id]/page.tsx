import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BlogEditor } from "@/components/admin/blog/BlogEditor";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { requireAdminPage } from "@/lib/admin-page-auth";
import { requireAdmin } from "@/lib/auth";
import { getBlogEditor } from "@/lib/blog-editor-store";
import { prisma } from "@/lib/prisma";
import { invalidatePublicContent } from "@/lib/public-cache";
import { saveBlogArticle, unpublishBlogArticle } from "../actions";

export default async function EditPostPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }>;
}) {
  await requireAdminPage();
  const [{ id }, { saved }] = await Promise.all([params, searchParams]);
  const editor = await getBlogEditor(id);
  if (!editor) notFound();
  const { post, document, version, hasDraft } = editor;
  const path = encodeURIComponent(id);

  async function deletePost() {
    "use server";
    await requireAdmin();
    const deleted = await prisma.post.deleteMany({ where: { id, type: "BLOG" } });
    if (deleted.count) invalidatePublicContent("blog", "news");
    redirect("/admin/blog");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-stone-900 sm:text-3xl">ブログ記事を編集</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-bold ${post.published ? "bg-emerald-100 text-emerald-900" : "bg-stone-200 text-stone-700"}`}>
          {post.published ? hasDraft ? "公開中・改稿あり" : "公開中" : "下書き"}
        </span>
      </div>
      {post.published && (
        <p className="text-sm text-stone-700">
          下書き保存とプレビューの間も公開版が表示されます。{" "}
          <Link href={`/blog/${path}`} prefetch={false} target="_blank" rel="noopener noreferrer" className="font-semibold text-orange-800 underline">現在の公開版を開く</Link>
        </p>
      )}
      <BlogEditor key={`${id}:${version}`} action={saveBlogArticle.bind(null, id, version)} initial={document} saved={saved} published={post.published} />
      <div className="space-y-3 border-t border-stone-200 pt-5">
        {post.published && (
          <details>
            <summary className="w-fit cursor-pointer text-sm font-semibold text-stone-700">公開停止の操作</summary>
            <form action={unpublishBlogArticle.bind(null, id, version)} className="mt-2 flex flex-wrap items-center gap-2">
              <p className="text-sm text-stone-700">公開を停止し、保存済みの内容を管理画面に残します。</p>
              <AdminSubmitButton className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-bold text-stone-800">公開を停止する</AdminSubmitButton>
            </form>
          </details>
        )}
        <form action={deletePost}>
          <AdminSubmitButton confirmation="この記事を完全に削除します。元に戻せません。削除しますか？" className="text-sm font-semibold text-red-700 hover:underline">
            この記事を削除
          </AdminSubmitButton>
        </form>
      </div>
    </div>
  );
}
