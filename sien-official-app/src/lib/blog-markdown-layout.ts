import type { Element, ElementContent, Root } from "hast";

function element(tagName: string, children: ElementContent[], properties: Element["properties"] = {}): Element {
  return { type: "element", tagName, properties, children };
}

function headingText(nodes: ElementContent[]): string {
  return nodes.map(node => {
    if (node.type === "text") return node.value;
    if (node.type !== "element") return "";
    if (node.tagName === "img") return String(node.properties.alt ?? "");
    if (node.tagName === "br") return " ";
    return headingText(node.children);
  }).join("");
}

function tableOfContents(tree: Root, compact: boolean) {
  const items: Element[] = [];
  let group: Element | undefined;
  let sublist: Element | undefined;

  function visit(node: Root | Element) {
    for (const child of node.children) {
      if (child.type !== "element" || child.properties.dataFootnotes !== undefined) continue;
      const { tagName, properties: { id } } = child;
      if ((tagName === "h2" || (!compact && tagName === "h3")) && typeof id === "string") {
        const title = headingText(child.children).replace(/\s+/g, " ").trim();
        if (!title) continue;
        const link = element("a", [{ type: "text", value: title }], { href: `#${encodeURIComponent(id)}` });
        const item = element("li", [link]);
        if (tagName === "h3" && group) {
          if (!sublist) {
            sublist = element("ul", []);
            group.children.push(sublist);
          }
          sublist.children.push(item);
        } else {
          items.push(item);
          group = tagName === "h2" ? item : undefined;
          sublist = undefined;
        }
      }
      visit(child);
    }
  }

  visit(tree);
  if (!items.length) return undefined;
  return compact
    ? element("blog-toc-compact", [element("ol", items, { role: "list" })])
    : element("blog-toc", [element("ol", items)]);
}

export function rehypeBlogMarkdownLayout() {
  // Keep a single Markdown tree so references, footnotes and heading IDs
  // resolve across sections. Run this after slugging and sanitization.
  return (tree: Root) => {
    const hasTag = (node: ElementContent, tag: string) => node.type === "element" && node.tagName === tag;
    const nodes = tree.children.filter((node): node is ElementContent => node.type !== "doctype");
    const guide = nodes.some(node =>
      node.type === "element" && node.tagName === "div" && node.properties.dataBlogGuide === "intro");
    const layout = (children: Element[]) =>
      guide ? [element("div", children, { className: ["blog-guide"] })] : children;
    const isMarker = (node: ElementContent, tag: string) => hasTag(node, tag) ||
      (node.type === "element" && node.tagName === "p" && node.children.length === 1 && hasTag(node.children[0], tag));
    const explicit = nodes.some(node => isMarker(node, "blogtoc"));
    const hidden = nodes.some(node => isMarker(node, "blogtocoff"));
    let contents = hidden ? undefined : tableOfContents(tree, guide);
    const content = nodes.flatMap(node => {
      if (isMarker(node, "blogtocoff")) return [];
      if (!isMarker(node, "blogtoc")) return [node];
      if (!contents) return [];
      const toc = contents;
      contents = undefined;
      return [toc];
    });
    if (explicit) contents = undefined;
    const chapterTag = content.some(node => hasTag(node, "h2")) ? "h2" : "h3";
    const firstChapter = content.findIndex(node => hasTag(node, chapterTag));

    if (firstChapter === -1) {
      tree.children = layout([
        ...(contents ? [contents] : []),
        element("div", content, { className: ["blog-chapter"] }),
      ]);
      return;
    }

    const intro = content.slice(0, firstChapter);
    const chapters: Element[] = [];
    for (const node of content.slice(firstChapter)) {
      if (hasTag(node, chapterTag)) {
        chapters.push(element("section", [], { className: ["blog-chapter"] }));
      }
      chapters[chapters.length - 1].children.push(node);
    }

    const hasIntro = intro.some(node => node.type === "element" || (node.type === "text" && node.value.trim()));
    const introLabel = !guide && intro.some(node => hasTag(node, "p"))
      ? [element("p", [{ type: "text", value: "はじめに" }], { className: ["blog-intro-label"] })]
      : [];
    tree.children = layout([
      ...(hasIntro ? [element("div", [...introLabel, ...intro], { className: ["blog-intro"] })] : []),
      ...(contents ? [contents] : []),
      ...chapters,
    ]);
  };
}
