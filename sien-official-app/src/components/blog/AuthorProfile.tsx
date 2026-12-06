import { getPublicSettings } from "@/lib/data/public-settings";
import { getProfile } from "@/lib/data/cms";
import Image from "next/image";
import React from "react";
import Link from "next/link";
import { ExternalLink, PenTool } from "lucide-react";

export async function AuthorProfile({ displayName }: { displayName: string }) {
  const [settings, profile] = await Promise.all([getPublicSettings(), getProfile()]);
  const role = "MIXエンジニア・音楽制作者";
  const title = profile?.title?.replace(/^mix engineer\s*\/\s*sound creator$/i, role) || role;
  return (
    <section className="mt-7" aria-labelledby="blog-author-heading">
      <div className="mb-2.5 flex items-center gap-2">
        <PenTool className="w-5 h-5 text-orange-700" />
        <h2 id="blog-author-heading" className="text-lg font-bold text-slate-800">この記事を書いた人</h2>
      </div>

      <div className="flex flex-col items-start gap-3 rounded-xl border border-[#e5e2de] bg-white p-4 @min-[40rem]/blog:flex-row @min-[40rem]/blog:gap-4 @min-[40rem]/blog:p-5">
        <div className="flex-shrink-0">
          <div className="size-14 overflow-hidden rounded-full bg-orange-100">
            <Image width={96} height={96}
              src={profile?.imageUrl || "/profile.jpg"} unoptimized
              alt=""
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="min-w-0 flex-1 wrap-anywhere">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold text-slate-900">{displayName}</h3>
            <span className="inline-block rounded-full bg-orange-50 px-2.5 py-1 text-xs font-bold text-orange-900">
              {title}
            </span>
          </div>

          <p className="mb-3 text-sm leading-relaxed text-slate-600">
            {profile?.bioShort || "ボーカルMIX・マスタリング、オリジナル楽曲制作を承ります。"}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={settings.twitterUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-[#000000] hover:text-white text-slate-700 text-xs font-bold transition-all duration-300"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M23.953 4.57a10 10 0 01-2.825.775 4.958 4.958 0 002.163-2.723c-.951.555-2.005.959-3.127 1.184a4.92 4.92 0 00-8.384 4.482C7.69 8.095 4.067 6.13 1.64 3.162a4.822 4.822 0 00-.666 2.475c0 1.71.87 3.213 2.188 4.096a4.904 4.904 0 01-2.228-.616v.06a4.923 4.923 0 003.946 4.827 4.996 4.996 0 01-2.212.085 4.936 4.936 0 004.604 3.417 9.867 9.867 0 01-6.102 2.105c-.39 0-.779-.023-1.17-.067a13.995 13.995 0 007.557 2.209c9.053 0 13.998-7.496 13.998-13.985 0-.21 0-.42-.015-.63A9.935 9.935 0 0024 4.59z"/></svg>
              Twitter
            </Link>
            <Link
              href={settings.youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-[#FF0000] hover:text-white text-slate-700 text-xs font-bold transition-all duration-300"
            >
              <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24"><path d="M23.498 6.186a3.016 3.016 0 00-2.122-2.136C19.505 3.5 12 3.5 12 3.5s-7.505 0-9.377.55a3.016 3.016 0 00-2.122 2.136C0 8.07 0 12 0 12s0 3.93.501 5.814a3.016 3.016 0 002.122 2.136c1.871.55 9.377.55 9.377.55s7.505 0 9.377-.55a3.016 3.016 0 002.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>
              YouTube
            </Link>
            <Link
              href="/works"
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-orange-600 hover:text-slate-900 text-slate-700 text-xs font-bold transition-all duration-300"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              制作実績を見る
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
