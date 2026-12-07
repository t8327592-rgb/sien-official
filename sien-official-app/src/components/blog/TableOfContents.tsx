import type { ReactNode } from "react";
import { ChevronDown, List } from "lucide-react";
import { GuideTableOfContents } from "./GuideTableOfContents";

export function TableOfContents({ children, compact = false }: { children?: ReactNode; compact?: boolean }) {
  if (compact) {
    return <GuideTableOfContents>{children}</GuideTableOfContents>;
  }

  const summary = (
    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-4 font-bold [&::-webkit-details-marker]:hidden">
      <span className="flex items-center gap-2">
        <List size={16} className="text-orange-800" aria-hidden="true" />
        目次
      </span>
      <ChevronDown size={16} className="text-orange-800 group-open:rotate-180" aria-hidden="true" />
    </summary>
  );
  const links = (
    <nav
      aria-label="記事の目次"
      className="mx-4 border-t border-[#f0e4db] pt-2 pb-3 text-sm [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:py-1 [&_a]:text-slate-800 [&_a:hover]:text-orange-800 [&_ol]:pl-5 [&_ul]:list-[circle] @min-[48rem]/blog:[&_a]:min-h-7"
    >
      {children}
    </nav>
  );

  return (
    <div className="rounded-xl border border-[#ecdcd0] bg-[#fffaf5]">
      <details className="group @min-[48rem]/blog:hidden">
        {summary}
        {links}
      </details>
      <details open className="group hidden @min-[48rem]/blog:block">
        {summary}
        {links}
      </details>
    </div>
  );
}
