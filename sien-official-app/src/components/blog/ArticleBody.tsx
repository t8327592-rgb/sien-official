import ReactMarkdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { rehypeArticleSanitize } from "@/lib/article-sanitize";
import { rehypeBlogMarkdownLayout } from "@/lib/blog-markdown-layout";
import { MDXComponents } from "./MDXComponents";
import styles from "./article-body.module.css";
import guideStyles from "./article-guide.module.css";

export function ArticleBody({ content }: { content: string }) {
  return (
    <div className={`${styles.body} ${guideStyles.scope}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeRaw, rehypeSlug, rehypeArticleSanitize, rehypeBlogMarkdownLayout]}
        components={MDXComponents}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
