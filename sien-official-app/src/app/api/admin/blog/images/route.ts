import { isAdminRequest } from "@/lib/admin-api-auth";
import { ApiError, apiErrorResponse } from "@/lib/api-input";
import { blogMediaPath, MAX_BLOG_IMAGE_BYTES } from "@/lib/blog-blocks";
import { normalizeImage } from "@/lib/image-input";
import { prisma } from "@/lib/prisma";

export async function POST(request: Request) {
  if (!(await isAdminRequest(request))) return Response.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const format = /^image\/(jpeg|png|webp)$/.exec(request.headers.get("content-type") ?? "")?.[1];
    if (!format || !request.body) throw new ApiError(400, "JPEG・PNG・WebP画像を選択してください。");
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BLOG_IMAGE_BYTES) {
          await reader.cancel().catch(() => {});
          throw new ApiError(413, "画像は4MB以下にしてください。");
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const bytes = await normalizeImage(Buffer.concat(chunks, size), format);
    const image = await prisma.blogImage.create({ data: { bytes }, select: { id: true } });
    return Response.json({ url: blogMediaPath(image.id) }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error) ?? Response.json({ error: "画像を保存できませんでした。" }, { status: 500 });
  }
}
