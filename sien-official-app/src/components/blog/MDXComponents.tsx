import { Children, cloneElement, isValidElement, type ReactNode } from "react";
import Image from "next/image";
import type { Components, ExtraProps } from "react-markdown";
import { ChevronDown } from "lucide-react";
import { isBlogDiagramPreset } from "@/lib/blog-diagrams";
import { ArticleSummary } from "./ArticleSummary";
import { BlogDiagram } from "./BlogDiagram";
import { InfoBox, type AlertType } from "./InfoBox";
import { KeyPoints } from "./KeyPoints";
import { ProsCons } from "./ProsCons";
import { SummaryCard } from "./SummaryCard";
import { TableOfContents } from "./TableOfContents";

function htmlProps<T extends ExtraProps>(props: T) {
  const clean = { ...props };
  delete clean.node;
  return clean;
}

function positiveDimension(value: number | string | undefined, fallback: number) {
  const size = Number(value);
  return Number.isSafeInteger(size) && size > 0 ? size : fallback;
}

export const MDXComponents: Components & {
  articlesummary: typeof ArticleSummary;
  keypoints: typeof KeyPoints;
  proscons: typeof ProsCons;
  summarycard: typeof SummaryCard;
  "blog-toc": typeof TableOfContents;
  "blog-toc-compact": typeof TableOfContents;
} = {
  articlesummary: ArticleSummary,
  keypoints: KeyPoints,
  proscons: ProsCons,
  summarycard: SummaryCard,
  "blog-toc": TableOfContents,
  "blog-toc-compact": ({ children }) => <TableOfContents compact>{children}</TableOfContents>,

  blockquote: ({ children, ...props }) => {
    const blocks = Children.toArray(children);
    const lead = blocks.find(child => typeof child !== "string" || child.trim());
    if (isValidElement<{ children?: ReactNode }>(lead)) {
      const [first, ...rest] = Children.toArray(lead.props.children);
      const alert = typeof first === "string" ? first.match(/^\[!(NOTE|IMPORTANT|WARNING|CAUTION|SUCCESS|TIP)\]\s*/i) : null;
      if (alert && typeof first === "string") {
        const body = first.slice(alert[0].length);
        return (
          <InfoBox type={alert[1].toUpperCase() as AlertType} id={props.id}>
            {blocks.map(block => block === lead ? (body || rest.length ? cloneElement(lead, {}, body, ...rest) : null) : block)}
          </InfoBox>
        );
      }
    }
    return (
      <blockquote {...htmlProps(props)} className="space-y-2 rounded-r-lg border-s-3 border-slate-300 bg-slate-50 px-3.5 py-2.5 text-slate-700">
        {children}
      </blockquote>
    );
  },

  table: ({ children, ...props }) => (
    <div role="region" aria-label="記事内の表" tabIndex={0} className="max-w-full overflow-x-auto rounded-lg border border-[#e5e2de]">
      <table {...htmlProps(props)} className="w-full border-collapse text-left text-sm leading-relaxed">
        {children}
      </table>
    </div>
  ),
  th: props => (
    <th {...htmlProps(props)} className="min-w-28 border-b border-[#e5e2de] bg-[#f7f3ef] p-2.5 align-top font-bold text-slate-800" />
  ),
  td: props => (
    <td {...htmlProps(props)} className="min-w-28 border-b border-[#e5e2de] p-2.5 align-top text-slate-700" />
  ),

  p: ({ node, children, ...props }) => {
    const onlyChild = node?.children.length === 1 ? node.children[0] : undefined;
    const image = onlyChild?.type === "element" && onlyChild.tagName === "a" && onlyChild.children.length === 1
      ? onlyChild.children[0] : onlyChild;
    if (image?.type === "element" && image.tagName === "img") {
      const caption = image.properties.alt;
      return (
        <figure id={props.id} className="text-center [&_img]:mx-auto [&_img]:block [&_img]:w-full">
          {children}
          {typeof caption === "string" && caption && (
            <figcaption className="mt-2 text-xs leading-relaxed text-slate-600">{caption}</figcaption>
          )}
        </figure>
      );
    }
    return <p {...props}>{children}</p>;
  },
  img: ({ src, alt, width, height, ...props }) => (
    <Image
      {...htmlProps(props)}
      src={typeof src === "string" && src ? src : "/profile.jpg"}
      alt={alt ?? ""}
      width={positiveDimension(width, 784)}
      height={positiveDimension(height, 441)}
      unoptimized
      loading="lazy"
      className="inline-block h-auto max-w-full rounded-lg"
    />
  ),
  figure: ({ node, children, ...props }) => {
    const preset = node?.properties.dataBlogDiagram;
    const description = node?.properties.dataBlogDescription;
    if (isBlogDiagramPreset(preset)) {
      return <BlogDiagram id={props.id} preset={preset} description={typeof description === "string" ? description : undefined}>{children}</BlogDiagram>;
    }
    return <figure {...props} className="text-center [&_img]:mx-auto [&_img]:block [&_img]:w-full">{children}</figure>;
  },
  figcaption: props => <figcaption {...htmlProps(props)} className="mt-2 text-xs leading-relaxed text-slate-600" />,

  details: ({ children, ...props }) => (
    <details {...htmlProps(props)} className="group rounded-xl border border-[#e5e2de] bg-white px-3.5 [&>p]:pb-3">
      {children}
    </details>
  ),
  summary: ({ children, ...props }) => (
    <summary {...htmlProps(props)} className="flex min-h-11 cursor-pointer list-none items-center gap-2 py-2 text-sm font-bold [&::-webkit-details-marker]:hidden">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-orange-50 text-orange-800" aria-hidden="true">Q</span>
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronDown size={16} className="shrink-0 text-orange-800 group-open:rotate-180" aria-hidden="true" />
    </summary>
  ),
};
