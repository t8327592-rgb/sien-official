import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { formatPublicDate } from "@/lib/public-format";
import { ArticleBody } from "./ArticleBody";
import { AuthorProfile } from "./AuthorProfile";
import { CallToAction } from "./CallToAction";

type DisplayArticle = {
  title: string;
  category: string | null;
  content: string;
  imageUrl: string | null;
  createdAt: Date | string;
};

type ArticleLink = { id: string; title: string; imageUrl: string | null };

export function BlogArticle({ post, relatedPosts }: { post: DisplayArticle; relatedPosts: ArticleLink[] }) {
  const supervisor = "しえん";
  const readingTime = Math.max(1, Math.ceil(post.content.length / 400));
  const createdAt = new Date(post.createdAt);
  const categoryPath = post.category ? `/blog?category=${encodeURIComponent(post.category)}` : null;

  return (
    <div className="@container/blog bg-[#f8f7f5]">
      <article className="bg-[#f8f7f5] px-4 pb-14 text-slate-900 @min-[40rem]/blog:px-6 @min-[48rem]/blog:pb-20">
        <div className="mx-auto max-w-[920px]">
          <nav aria-label="パンくずリスト" className="py-3 text-xs text-slate-600 @min-[40rem]/blog:py-4">
            <ol className="flex flex-wrap items-center gap-x-2">
              <li><Link href="/" className="inline-flex min-h-8 items-center hover:underline">ホーム</Link></li>
              <li className="flex items-center gap-2">
                <ChevronRight size={12} aria-hidden="true" />
                <Link href="/blog" className="inline-flex min-h-8 items-center hover:underline">ブログ</Link>
              </li>
              <li className="flex min-w-0 items-center gap-2 font-semibold text-orange-800">
                <ChevronRight size={12} className="shrink-0" aria-hidden="true" />
                {categoryPath ? (
                  <Link href={categoryPath} className="inline-flex min-h-8 items-center wrap-anywhere hover:underline">
                    {post.category}
                  </Link>
                ) : (
                  <span aria-current="page">記事詳細</span>
                )}
              </li>
            </ol>
          </nav>

          <header className={`grid items-center gap-5 rounded-[1.125rem] border border-[#ebded3] bg-linear-to-br from-[#fffdfb] to-[#fff2e5] p-4 @min-[40rem]/blog:p-6 ${post.imageUrl ? "@min-[48rem]/blog:grid-cols-[minmax(0,1.06fr)_minmax(0,1fr)] @min-[48rem]/blog:gap-6" : ""}`}>
            <div className="min-w-0">
              {post.category && (
                <span className="mb-3 inline-block max-w-full rounded-full bg-[#ffe9da] px-3 py-1 text-xs font-bold wrap-anywhere text-orange-900">
                  {post.category}
                </span>
              )}
              <h1 className="max-w-3xl text-[clamp(1.5rem,5.5cqw,2.375rem)] leading-[1.4] font-extrabold tracking-tight wrap-anywhere">
                {post.title}
              </h1>
              <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="grid size-6 place-items-center rounded-full bg-[#f0ddd1] font-bold text-orange-900" aria-hidden="true">{supervisor[0]}</span>
                  監修：{supervisor}
                </span>
                <span aria-hidden="true">·</span>
                <time dateTime={createdAt.toISOString()}>{formatPublicDate(createdAt)}</time>
                <span aria-hidden="true">·</span>
                <span>約{readingTime}分で読めます</span>
              </div>
            </div>
            {post.imageUrl && (
              <Image
                width={1600}
                height={900}
                src={post.imageUrl}
                alt=""
                unoptimized
                loading="eager"
                className="aspect-video w-full rounded-xl bg-white object-contain"
              />
            )}
          </header>
        </div>

        <div className="mx-auto mt-6 max-w-[784px] @min-[48rem]/blog:mt-7">
          <ArticleBody content={post.content} />

          <AuthorProfile displayName={supervisor} />

          {relatedPosts.length > 0 && (
            <section className="mt-7" aria-labelledby="blog-related-heading">
              <h2 id="blog-related-heading" className="mb-2.5 text-lg font-bold">関連記事</h2>
              <ul className="grid gap-2 @min-[40rem]/blog:grid-cols-2">
                {relatedPosts.map(relatedPost => (
                  <li key={relatedPost.id} className="min-w-0">
                    <Link
                      href={`/blog/${encodeURIComponent(relatedPost.id)}`}
                      className="group flex h-full min-h-12 items-center gap-3 rounded-xl border border-[#e5e2de] bg-white p-2.5 text-sm font-bold transition-colors hover:border-orange-400 hover:text-orange-800"
                    >
                      {relatedPost.imageUrl && (
                        <Image
                          width={96}
                          height={54}
                          src={relatedPost.imageUrl}
                          alt=""
                          unoptimized
                          className="aspect-video w-16 shrink-0 rounded-md object-cover"
                        />
                      )}
                      <span className="flex-1 wrap-anywhere">{relatedPost.title}</span>
                      <ArrowRight size={16} className="shrink-0 text-orange-800" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <CallToAction />
        </div>
      </article>
    </div>
  );
}
