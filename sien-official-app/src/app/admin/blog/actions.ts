"use server";

import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { ApiError } from "@/lib/api-input";
import { readBlogDocument } from "@/lib/blog-editor-input";
import { saveBlogDocument, unpublishBlogDocument } from "@/lib/blog-editor-store";
import { invalidatePublicContent } from "@/lib/public-cache";

type EditorActionState = { error?: string };

export async function saveBlogArticle(
  id: string | null,
  version: number,
  _previous: EditorActionState,
  formData: FormData,
): Promise<EditorActionState> {
  await requireAdmin();
  const intent = formData.get("intent");
  if (intent !== "draft" && intent !== "preview" && intent !== "publish") return { error: "保存方法を選択してください。" };
  const raw = formData.get("document");
  let document: unknown;
  try {
    if (typeof raw !== "string" || raw.length > 1800000) throw new Error();
    document = JSON.parse(raw);
  } catch { return { error: "記事データが大きすぎるか、読み取れませんでした。" }; }

  let postId: string;
  try {
    postId = await saveBlogDocument(id, version, readBlogDocument(document), intent === "publish");
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    console.error("Blog document could not be saved", error instanceof Error ? error.name : "");
    return { error: "記事を保存できませんでした。もう一度お試しください。" };
  }
  if (intent === "publish") invalidatePublicContent("blog", "news");
  const path = `/admin/blog/${encodeURIComponent(postId)}`;
  redirect(intent === "preview" ? `${path}/preview` : `${path}?saved=${intent}`);
}

export async function unpublishBlogArticle(id: string, version: number) {
  await requireAdmin();
  const path = `/admin/blog/${encodeURIComponent(id)}`;
  try {
    await unpublishBlogDocument(id, version);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) redirect(`${path}?saved=conflict`);
    throw error;
  }
  invalidatePublicContent("blog", "news");
  redirect(`${path}?saved=unpublished`);
}
