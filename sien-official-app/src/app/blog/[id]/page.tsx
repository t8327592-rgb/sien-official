import { notFound } from "next/navigation";
import { BlogArticle } from "@/components/blog/BlogArticle";
import { getPostById, getRelatedPosts } from "@/lib/data/cms";
import { articleDescription, pageMetadata } from "@/lib/page-metadata";

export const revalidate = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await getPostById(id);
  if (!post || !post.published || post.type !== "BLOG") {
    return { title: "記事が見つかりません", robots: { index: false, follow: false } };
  }
  return pageMetadata(`/blog/${encodeURIComponent(post.id)}`, {
    title: `${post.title} | Sien-Official`,
    description: articleDescription(post.content),
  });
}

export default async function BlogPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const post = await getPostById(id);
  if (!post || !post.published || post.type !== "BLOG") notFound();

  const relatedPosts = await getRelatedPosts(post.category, post.id, 3);
  return <BlogArticle post={post} relatedPosts={relatedPosts} />;
}
