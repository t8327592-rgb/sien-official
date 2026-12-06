import { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api-input";
import { draftFromPost, type BlogDocument } from "@/lib/blog-blocks";
import { blogMediaIds, getBlogSaveContent, readBlogBlocks, readBlogDocument } from "@/lib/blog-editor-input";
import { validateImageSource } from "@/lib/image-input";
import { prisma } from "@/lib/prisma";

function blocksFromPublished(value: Prisma.JsonValue | undefined) {
  if (!value) return undefined;
  if (typeof value !== "object" || Array.isArray(value) || value.format !== 1) throw new Error("Unsupported blog editor version");
  return readBlogBlocks(value.blocks);
}

export async function getBlogEditor(postId: string) {
  const post = await prisma.post.findUnique({ where: { id: postId, type: "BLOG" }, include: { blogEditor: true } });
  if (!post) return null;
  const editor = post.blogEditor;
  const document = editor?.draft
    ? readBlogDocument(editor.draft) : draftFromPost(post, blocksFromPublished(editor?.publishedBlocks));
  return { post, document, version: editor?.version ?? 0, hasDraft: Boolean(editor?.draft) };
}

async function lockBlogPost(tx: Prisma.TransactionClient, postId: string, expected: number) {
  const [post] = await tx.$queryRaw<{ id: string; published: boolean; imageUrl: string | null }[]>`
    SELECT "id", "published", "imageUrl" FROM "Post" WHERE "id" = ${postId} AND "type" = 'BLOG' FOR UPDATE
  `;
  if (!post) throw new ApiError(404, "ブログ記事が見つかりません。");
  const editor = await tx.blogEditorState.findUnique({ where: { postId }, select: { version: true, draft: true } });
  if ((editor?.version ?? 0) !== expected) {
    throw new ApiError(409, "別の画面で記事が更新されました。編集中の内容を控えてから、記事を開き直してください。");
  }
  return { post, editor };
}

export async function saveBlogDocument(postId: string | null, expected: number, document: BlogDocument, publish: boolean) {
  const content = getBlogSaveContent(document, publish);
  return prisma.$transaction(async tx => {
    const current = postId ? await lockBlogPost(tx, postId, expected) : null;
    let imageUrl = document.imageUrl;
    if (imageUrl?.startsWith("data:") && imageUrl !== current?.post.imageUrl) {
      const saved = current?.editor?.draft;
      if (!saved || typeof saved !== "object" || Array.isArray(saved) || saved.imageUrl !== imageUrl) {
        imageUrl = await validateImageSource(imageUrl);
      }
    }
    const snapshot = { ...document, imageUrl };
    const data = { title: document.title || "無題の記事", category: document.category || null, imageUrl, content };
    if (publish) {
      const ids = blogMediaIds(content, imageUrl);
      if (ids.length) {
        const result = await tx.blogImage.updateMany({ where: { id: { in: ids } }, data: { isPublic: true } });
        if (result.count !== ids.length) throw new ApiError(400, "見つからない画像があります。画像を選び直してください。");
      }
    }
    let id: string;
    if (!current) {
      const post = await tx.post.create({ data: { ...data, type: "BLOG", published: publish }, select: { id: true } });
      id = post.id;
    } else {
      id = current.post.id;
      if (publish || !current.post.published) {
        await tx.post.update({ where: { id }, data: { ...data, published: publish } });
      }
    }
    const revisions = publish
      ? { draft: Prisma.DbNull, publishedBlocks: { format: 1, blocks: document.blocks } }
      : { draft: snapshot };
    await tx.blogEditorState.upsert({
      where: { postId: id },
      create: { postId: id, ...revisions },
      update: { ...revisions, version: { increment: 1 } },
    });
    return id;
  });
}

export async function unpublishBlogDocument(postId: string, expected: number) {
  await prisma.$transaction(async tx => {
    await lockBlogPost(tx, postId, expected);
    await tx.post.update({ where: { id: postId }, data: { published: false } });
    await tx.blogEditorState.upsert({
      where: { postId },
      create: { postId },
      update: { version: { increment: 1 } },
    });
  });
}
