import rehypeSanitize, { defaultSchema, type Options } from "rehype-sanitize";
import type { Root, Element } from "hast";

const prefix = "user-content-";
const schema: Options = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "articlesummary", "keypoints", "proscons", "summarycard", "figure", "figcaption", "blogtoc", "blogtocoff"],
  attributes: {
    ...defaultSchema.attributes,
    a: defaultSchema.attributes?.a?.map(attribute =>
      Array.isArray(attribute) && attribute[0] === "className" ? [...attribute, "blog-button"] : attribute) ?? [],
    div: [
      ...(defaultSchema.attributes?.div ?? []),
      ["dataBlogGuide", "intro", "cases"],
      ["dataBlogTone", "included", "extra", "individual", "warning"],
    ],
    dl: [...(defaultSchema.attributes?.dl ?? []), ["dataBlogGuide", "rates"]],
    details: [...(defaultSchema.attributes?.details ?? []), ["dataBlogGuide", "detail"]],
    figure: [...(defaultSchema.attributes?.figure ?? []), "dataBlogDiagram", "dataBlogDescription"],
  },
  strip: [...(defaultSchema.strip ?? []), "style", "iframe", "object", "embed", "form", "svg", "math"],
  clobberPrefix: prefix,
};

// Run after raw HTML parsing and heading slug generation. The default schema
// strips event handlers, inline styles and unsafe URLs, and prefixes IDs.
export function rehypeArticleSanitize() {
  const sanitize = rehypeSanitize(schema);
  return (tree: Root) => {
    const elements: Element[] = [];
    function collect(node: Root | Element) {
      for (const child of node.children) {
        if (child.type === "element") { elements.push(child); collect(child); }
      }
    }
    collect(tree);
    const targets = new Set(elements.flatMap(node => [node.properties.id, node.properties.name])
      .filter((value): value is string => typeof value === "string"));
    // Keep in-article links/footnotes aligned with the prefixed IDs. The TOC
    // uses the sanitized IDs. Links to targets outside this tree stay intact.
    for (const node of elements) {
      const href = node.properties.href;
      if (node.tagName !== "a" || typeof href !== "string" || !href.startsWith("#")) continue;
      try {
        if (targets.has(decodeURIComponent(href.slice(1)))) node.properties.href = `#${prefix}${href.slice(1)}`;
      } catch { /* Leave malformed fragments for the sanitizer to handle. */ }
    }
    return sanitize(tree);
  };
}
