import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function CallToAction() {
  return (
    <section className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[1rem] border border-[#ebd6c7] bg-[#fff0e4] p-4 @min-[40rem]/blog:p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">歌ってみたのMIXを相談する</h2>
        <p className="mt-1 text-sm leading-relaxed text-[#674b3b]">録音や素材の準備で迷っている段階でもご相談いただけます。</p>
      </div>
      <Link
        href="/order?intent=CONSULTATION"
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#993b14] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#7f2f0d]"
      >
        MIXについて相談する
        <ArrowRight size={16} className="shrink-0" aria-hidden="true" />
      </Link>
    </section>
  );
}
