"use client";

import { memo, useLayoutEffect, useRef, type CSSProperties } from "react";
import {
  layoutDocument,
  type PlacedLine,
} from "@/modules/scripts/screenplay/page-layout";
import { pageGeometry, MEASURE } from "@/modules/scripts/screenplay/geometry";
import {
  ELEMENT_LABELS,
  type Block,
  type ScreenplayDoc,
} from "@/modules/scripts/screenplay/model";
import styles from "./writing-workspace.module.css";

export const fragmentStart = (element: HTMLElement) =>
  Number(element.dataset.fragmentStart ?? 0);
export const fragmentEnd = (element: HTMLElement) =>
  Number(element.dataset.fragmentEnd ?? 0);
export function fragmentFor(
  root: HTMLElement | null,
  id: string,
  offset: number,
): HTMLElement | null {
  const all = Array.from(
    root?.querySelectorAll<HTMLElement>(
      `[data-block-id="${CSS.escape(id)}"]`,
    ) ?? [],
  );
  return (
    all.find(
      (el, i) =>
        offset >= fragmentStart(el) &&
        (offset < fragmentEnd(el) ||
          (i === all.length - 1 && offset <= fragmentEnd(el))),
    ) ??
    all[0] ??
    null
  );
}

const FragmentBlock = memo(function FragmentBlock({
  block,
  lines,
  editable,
}: {
  block: Block;
  lines: PlacedLine[];
  editable: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const first = lines[0],
    last = lines[lines.length - 1];
  const start = first.start ?? 0,
    end = last.end ?? block.text.length;
  const text = block.text.slice(start, end);
  useLayoutEffect(() => {
    if (ref.current && ref.current.textContent !== text)
      ref.current.textContent = text;
  }, [text]);
  const dual = first.dual;
  const width = dual
    ? block.type === "parenthetical"
      ? 14
      : 18
    : MEASURE[block.type];
  return (
    <div
      ref={ref}
      data-block-id={block.id}
      data-type={block.type}
      data-fragment-start={start}
      data-fragment-end={end}
      data-page={first.row}
      data-scene-number={
        block.type === "scene_heading" ? block.sceneNumber : undefined
      }
      className={styles.scriptBlock}
      style={
        {
          top: first.row * 16,
          left: first.col * 9.6,
          width: width * 9.6,
          maxWidth: `calc(100% - ${first.col * 9.6}px)`,
          minHeight: lines.length * 16,
          fontWeight: first.bold ? 700 : 400,
          fontStyle: first.italic ? "italic" : undefined,
          textTransform: [
            "scene_heading",
            "character",
            "transition",
            "shot",
          ].includes(block.type)
            ? "uppercase"
            : undefined,
          textAlign: block.type === "centered" ? "center" : undefined,
        } as CSSProperties
      }
      contentEditable={editable ? "plaintext-only" : undefined}
      suppressContentEditableWarning
      role="textbox"
      aria-label={ELEMENT_LABELS[block.type] + (start ? " (continued)" : "")}
      aria-multiline="true"
      aria-readonly={!editable}
      spellCheck={
        block.type === "action" ||
        block.type === "dialogue" ||
        block.type === "general"
      }
      data-placeholder={
        block.type === "scene_heading"
          ? "INT. LOCATION - DAY"
          : block.type === "action"
            ? "Begin with what we see…"
            : ""
      }
    />
  );
});

/** Actual fixed-size pages, including editable continuations of the same underlying block. */
export const PaginatedPages = memo(function PaginatedPages({
  doc,
  editable = false,
}: {
  doc: ScreenplayDoc;
  editable?: boolean;
}) {
  const layout = layoutDocument(doc),
    geometry = pageGeometry(doc),
    byId = new Map(doc.blocks.map((b) => [b.id, b]));
  return (
    <>
      {layout.pages.map((lines, index) => {
        const groups = new Map<string, PlacedLine[]>();
        for (const line of lines)
          if (line.blockId) {
            const current = groups.get(line.blockId) ?? [];
            current.push(line);
            groups.set(line.blockId, current);
          }
        return (
          <section
            key={index}
            className={styles.paper}
            data-screenplay-page={index + 1}
            style={{
              width: (geometry.width * 4) / 3,
              height: (geometry.height * 4) / 3,
            }}
            aria-label={`Screenplay page ${index + 1}`}
          >
            {index > 0 && (
              <span className={styles.pageNumber}>{index + 1}.</span>
            )}
            <div
              className={styles.paperBody}
              style={{
                left: (geometry.left * 4) / 3,
                top: (geometry.top * 4) / 3,
                width: geometry.columns * 9.6,
                height: geometry.lines * 16,
              }}
            >
              {[...groups].map(([id, group]) => (
                <FragmentBlock
                  key={id}
                  block={byId.get(id)!}
                  lines={group}
                  editable={editable}
                />
              ))}
              {lines
                .filter((l) => l.marker)
                .map((line, i) => (
                  <span
                    key={`continuation-${i}`}
                    className={styles.continuation}
                    style={{ top: line.row * 16, left: line.col * 9.6 }}
                  >
                    {line.text}
                  </span>
                ))}
              {groups.size === 0 && index === 0 && doc.blocks.length === 0 && (
                <span className={styles.emptyPaper}>
                  The story starts here.
                </span>
              )}
            </div>
          </section>
        );
      })}
    </>
  );
});
