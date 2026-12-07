"use client";

import { ChevronDown, List, X } from "lucide-react";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AccessibleModal } from "@/components/ui/AccessibleModal";
import styles from "./guide-table-of-contents.module.css";

const topInset = 80;

export function GuideTableOfContents({ children }: { children?: ReactNode }) {
  const inline = useRef<HTMLDetailsElement>(null);
  const [buttonRight, setButtonRight] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const details = inline.current;
    const guide = details?.closest(".blog-guide");
    if (!details || !guide) return;

    function update() {
      if (!details || !guide) return;
      const toc = details.getBoundingClientRect();
      const article = guide.getBoundingClientRect();
      if (!toc.width) {
        details.open = false;
        setOpen(false);
      }
      const pastToc = toc.width > 0 && toc.bottom <= topInset && article.bottom > topInset;
      setButtonRight(pastToc ? Math.max(16, window.innerWidth - article.right) : null);
    }

    const resize = new ResizeObserver(update);
    resize.observe(details);
    resize.observe(guide);
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);
    update();

    return () => {
      resize.disconnect();
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, []);

  function followSection(event: MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (!(event.target instanceof Element) || !event.target.closest('a[href^="#"]')) return;
    if (inline.current) inline.current.open = false;
    event.currentTarget.closest("dialog")?.close();
    setOpen(false);
  }

  return (
    <>
      <nav aria-label="記事の目次" className={`blog-guide-toc ${styles.desktop}`}>
        <p>目次</p>
        {children}
      </nav>
      <details ref={inline} className={`blog-guide-toc ${styles.inline}`}>
        <summary>
          <span><List size={16} aria-hidden="true" />目次</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <nav aria-label="記事の目次" onClick={followSection}>{children}</nav>
      </details>
      {buttonRight !== null && createPortal(
        <button
          type="button"
          className={styles.trigger}
          style={{ insetInlineEnd: buttonRight }}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={event => {
            event.currentTarget.focus();
            setOpen(true);
          }}
        >
          <List size={16} aria-hidden="true" />目次を開く
        </button>,
        document.body,
      )}
      {open && (
        <AccessibleModal label="記事の目次" onClose={() => setOpen(false)}>
          <div className={styles.panel}>
            <div className={styles.panelHeader}>
              <p>目次</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="目次を閉じる">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="記事の目次" className="blog-guide-toc" onClick={followSection}>{children}</nav>
          </div>
        </AccessibleModal>
      )}
    </>
  );
}
