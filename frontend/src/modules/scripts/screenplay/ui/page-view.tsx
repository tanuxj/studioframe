"use client";

import { memo, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils/cn";
import type { Block, ScreenplayDoc } from "@/modules/scripts/screenplay/model";
import styles from "./screenplay.module.css";
import { PaginatedPages } from "./paginated-pages";

/**
 * One screenplay element. The DOM owns the text while the writer types (so the caret never jumps); React only
 * writes it when the model changed from elsewhere (undo, restore, merge).
 */
export const BlockView = memo(function BlockView({
  block,
  editable,
}: {
  block: Block;
  editable: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.textContent !== block.text) el.textContent = block.text;
  }, [block.text]);
  return (
    <div
      ref={ref}
      data-block-id={block.id}
      data-type={block.type}
      data-scene-number={
        block.type === "scene_heading" ? block.sceneNumber : undefined
      }
      className={cn(
        styles.block,
        styles[`t_${block.type}`],
        !editable && styles.readonly,
      )}
      contentEditable={
        editable && block.type !== "page_break" ? "plaintext-only" : undefined
      }
      suppressContentEditableWarning
      spellCheck={block.type === "action" || block.type === "dialogue"}
      role={block.type === "page_break" ? "separator" : "textbox"}
      aria-multiline={block.type !== "page_break" || undefined}
      aria-readonly={!editable || undefined}
      aria-label={block.type === "page_break" ? "Page break" : undefined}
    />
  );
});

export function PageMark({ page }: { page: number }) {
  return (
    <div className={styles.pageMark} aria-hidden="true">
      <span>{page}.</span>
    </div>
  );
}

/** Read-only rendering of a script (history preview). Uses the same classes, so it matches the editor exactly. */
/** For each block that starts a new page, the page number: pure, so it can be computed during render. */
export function pageMarks(
  blocks: Block[],
  pageOf: Map<string, number> | undefined,
): Map<string, number> {
  const marks = new Map<string, number>();
  let prev = 1;
  for (const b of blocks) {
    const p = pageOf?.get(b.id) ?? prev;
    if (p > prev) marks.set(b.id, p);
    prev = Math.max(prev, p);
  }
  return marks;
}

/** Read-only rendering of a script (history preview). Uses the same classes, so it matches the editor exactly. */
export function PageView({
  doc,
  pages,
  className,
}: {
  doc: ScreenplayDoc;
  pages?: Map<string, number>;
  className?: string;
}) {
  void pages;
  return (
    <div className={className}>
      <PaginatedPages doc={doc} />
    </div>
  );
}

export function TitlePageView({
  doc,
  className,
}: {
  doc: ScreenplayDoc;
  className?: string;
}) {
  const t = doc.titlePage;
  if (
    !t.title &&
    !t.author &&
    !t.credit &&
    !t.source &&
    !t.draftDate &&
    !t.contact
  )
    return null;
  return (
    <div
      className={cn(styles.sheet, styles.titleSheet, className)}
      style={
        doc.settings?.paperSize === "a4"
          ? { width: "210mm", minHeight: "297mm" }
          : { minHeight: "11in" }
      }
      aria-label="Title page"
    >
      {t.title && <h2 className={styles.titlePageTitle}>{t.title}</h2>}
      {t.credit && <p className={styles.titlePageLine}>{t.credit}</p>}
      {t.author && <p className={styles.titlePageLine}>{t.author}</p>}
      {t.source && <p className={styles.titlePageLine}>{t.source}</p>}
      {t.draftDate && <p className={styles.titlePageLine}>{t.draftDate}</p>}
      {t.contact && <p className={styles.titlePageContact}>{t.contact}</p>}
    </div>
  );
}
