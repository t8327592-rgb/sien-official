import { isAdmin } from "@/lib/auth";
import { BLOG_MEDIA_ID } from "@/lib/blog-blocks";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = BLOG_MEDIA_ID.test(id) ? await prisma.blogImage.findUnique({ where: { id } }) : null;
  if (!image || (!image.isPublic && !(await isAdmin()))) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  return new Response(new Uint8Array(image.bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(image.bytes.byteLength),
      "Cache-Control": image.isPublic ? "public, max-age=31536000, immutable" : "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
