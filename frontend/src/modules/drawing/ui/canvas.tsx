"use client";

import { useEffect, useRef, useState } from "react";
import { arrowHead, newShapeId, shapeAt, shapeBounds, simplifyStroke, strokePath, textWidth, MAX_SHAPES, MAX_TEXT, type DrawingDoc, type Pt, type Shape } from "@/modules/drawing/model";
import styles from "./drawing.module.css";

export type Tool = "pen" | "brush" | "eraser" | "line" | "arrow" | "rect" | "ellipse" | "text" | "move" | "hand";
export const MAX_ZOOM = 6;

export type View = { zoom: number; vx: number; vy: number };
export const fitView: View = { zoom: 1, vx: 0, vy: 0 };

/** Keep the visible window inside the canvas. */
export function clampView(v: View, doc: { width: number; height: number }): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom));
  const vw = doc.width / zoom;
  const vh = doc.height / zoom;
  return { zoom, vx: Math.min(Math.max(0, v.vx), doc.width - vw), vy: Math.min(Math.max(0, v.vy), doc.height - vh) };
}

/** Zoom keeping the canvas point under (px, py) in place. */
export function zoomAt(v: View, doc: { width: number; height: number }, factor: number, p: Pt): View {
  const zoom = Math.min(MAX_ZOOM, Math.max(1, v.zoom * factor));
  const ox = (p[0] - v.vx) / (doc.width / v.zoom);
  const oy = (p[1] - v.vy) / (doc.height / v.zoom);
  return clampView({ zoom, vx: p[0] - ox * (doc.width / zoom), vy: p[1] - oy * (doc.height / zoom) }, doc);
}

export function ShapeEl({ s, imageHref, dim }: { s: Shape; imageHref: (assetId: string) => string; dim?: boolean }) {
  const o = dim ? 0.25 : undefined;
  switch (s.type) {
    case "pen":
    case "brush":
      return <path d={strokePath(s.points)} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" opacity={o ?? (s.type === "brush" ? 0.7 : undefined)} />;
    case "line":
      return <line x1={s.from[0]} y1={s.from[1]} x2={s.to[0]} y2={s.to[1]} stroke={s.color} strokeWidth={s.width} strokeLinecap="round" opacity={o} />;
    case "arrow": {
      const [a, b] = arrowHead(s.from, s.to, 12 + s.width * 2);
      return (
        <g stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={o}>
          <line x1={s.from[0]} y1={s.from[1]} x2={s.to[0]} y2={s.to[1]} />
          <polyline points={`${a[0]},${a[1]} ${s.to[0]},${s.to[1]} ${b[0]},${b[1]}`} />
        </g>
      );
    }
    case "rect": {
      const b = shapeBounds(s);
      return <rect x={b.x} y={b.y} width={b.w} height={b.h} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.width} strokeLinejoin="round" opacity={o} />;
    }
    case "ellipse": {
      const b = shapeBounds(s);
      return <ellipse cx={b.x + b.w / 2} cy={b.y + b.h / 2} rx={b.w / 2} ry={b.h / 2} fill={s.fill ?? "none"} stroke={s.color} strokeWidth={s.width} opacity={o} />;
    }
    case "text":
      return (
        <text x={s.x} y={s.y} fill={s.color} fontSize={s.size} fontFamily="Arial, Helvetica, sans-serif" opacity={o} style={{ userSelect: "none" }}>
          {s.text.split("\n").map((l, i) => (
            <tspan key={i} x={s.x} dy={i === 0 ? 0 : s.size * 1.2}>
              {l}
            </tspan>
          ))}
        </text>
      );
    case "image":
      return <image href={imageHref(s.assetId)} x={s.x} y={s.y} width={s.w} height={s.h} preserveAspectRatio="xMidYMid meet" opacity={o ?? s.opacity} />;
  }
}

export function translate(s: Shape, dx: number, dy: number): Shape {
  switch (s.type) {
    case "pen":
    case "brush":
      return { ...s, points: s.points.map((p) => [p[0] + dx, p[1] + dy] as Pt) };
    case "line":
    case "arrow":
      return { ...s, from: [s.from[0] + dx, s.from[1] + dy], to: [s.to[0] + dx, s.to[1] + dy] };
    default:
      return { ...s, x: s.x + dx, y: s.y + dy };
  }
}

type Props = {
  doc: DrawingDoc;
  editable: boolean;
  tool: Tool;
  color: string;
  width: number;
  fill: boolean;
  view: View;
  onView: (v: View) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onCommit: (shapes: Shape[]) => void;
  imageHref: (assetId: string) => string;
};

type Drag =
  | { kind: "draw"; shape: Shape }
  | { kind: "erase"; ids: Set<string> }
  | { kind: "move"; id: string; start: Pt; dx: number; dy: number }
  | { kind: "pan"; start: Pt; view: View }
  | { kind: "text"; at: Pt };

export function DrawingCanvas({ doc, editable, tool, color, width, fill, view, onView, selectedId, onSelect, onCommit, imageHref }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [textEdit, setTextEdit] = useState<{ x: number; y: number; value: string; px: number } | null>(null);

  const vw = doc.width / view.zoom;
  const vh = doc.height / view.zoom;

  const toCanvas = (e: { clientX: number; clientY: number }): Pt => {
    const r = (svgRef.current as SVGSVGElement).getBoundingClientRect();
    return [view.vx + ((e.clientX - r.left) / r.width) * vw, view.vy + ((e.clientY - r.top) / r.height) * vh];
  };
  const pixelsPerUnit = () => (svgRef.current ? svgRef.current.getBoundingClientRect().width / vw : 1);

  // Ctrl/Cmd + wheel zooms around the pointer. A native listener, because React's wheel handlers are passive.
  const viewRef = useRef({ view, doc, onView });
  useEffect(() => {
    viewRef.current = { view, doc, onView };
  });
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { view: v, doc: d, onView: set } = viewRef.current;
      const r = el.getBoundingClientRect();
      const p: Pt = [v.vx + ((e.clientX - r.left) / r.width) * (d.width / v.zoom), v.vy + ((e.clientY - r.top) / r.height) * (d.height / v.zoom)];
      set(zoomAt(v, d, e.deltaY < 0 ? 1.15 : 1 / 1.15, p));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const down = (e: React.PointerEvent<SVGSVGElement>) => {
    if (textEdit) return;
    const panning = tool === "hand" || e.button === 1;
    if (e.button !== 0 && e.button !== 1) return;
    if (!panning && !editable) return;
    const p = toCanvas(e);
    (e.currentTarget as SVGSVGElement).setPointerCapture(e.pointerId);
    if (panning) {
      e.preventDefault();
      setDrag({ kind: "pan", start: [e.clientX, e.clientY], view });
      return;
    }
    switch (tool) {
      case "pen":
      case "brush":
        setDrag({ kind: "draw", shape: { id: newShapeId(), type: tool, color, width: tool === "brush" ? Math.max(width * 2, 8) : width, points: [p] } });
        break;
      case "line":
      case "arrow":
        setDrag({ kind: "draw", shape: { id: newShapeId(), type: tool, color, width, from: p, to: p } });
        break;
      case "rect":
      case "ellipse":
        setDrag({ kind: "draw", shape: { id: newShapeId(), type: tool, color, width, x: p[0], y: p[1], w: 0, h: 0, fill: fill ? color : null } });
        break;
      case "eraser": {
        const hit = shapeAt(doc.shapes, p, 8 / view.zoom);
        setDrag({ kind: "erase", ids: new Set(hit ? [hit.id] : []) });
        break;
      }
      case "text":
        if (doc.shapes.length >= MAX_SHAPES) return;
        // Open on pointer-up: the browser moves focus on mouse-down, which would blur a textarea opened now.
        setDrag({ kind: "text", at: p });
        break;
      case "move": {
        const hit = shapeAt(doc.shapes, p, 6 / view.zoom);
        onSelect(hit?.id ?? null);
        if (hit) setDrag({ kind: "move", id: hit.id, start: p, dx: 0, dy: 0 });
        break;
      }
    }
  };

  const move = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!drag) return;
    if (drag.kind === "pan") {
      const r = (svgRef.current as SVGSVGElement).getBoundingClientRect();
      const dx = ((e.clientX - drag.start[0]) / r.width) * (doc.width / drag.view.zoom);
      const dy = ((e.clientY - drag.start[1]) / r.height) * (doc.height / drag.view.zoom);
      onView(clampView({ ...drag.view, vx: drag.view.vx - dx, vy: drag.view.vy - dy }, doc));
      return;
    }
    const p = toCanvas(e);
    if (drag.kind === "draw") {
      const s = drag.shape;
      if (s.type === "pen" || s.type === "brush") setDrag({ kind: "draw", shape: { ...s, points: [...s.points, p].slice(0, 6000) } });
      else if (s.type === "line" || s.type === "arrow") setDrag({ kind: "draw", shape: { ...s, to: e.shiftKey ? snap45(s.from, p) : p } });
      else if (s.type === "rect" || s.type === "ellipse") {
        let w = p[0] - s.x;
        let h = p[1] - s.y;
        if (e.shiftKey) {
          const m = Math.max(Math.abs(w), Math.abs(h));
          w = Math.sign(w || 1) * m;
          h = Math.sign(h || 1) * m;
        }
        setDrag({ kind: "draw", shape: { ...s, w, h } });
      }
    } else if (drag.kind === "erase") {
      const hit = shapeAt(doc.shapes.filter((s) => !drag.ids.has(s.id)), p, 8 / view.zoom);
      if (hit) setDrag({ kind: "erase", ids: new Set([...drag.ids, hit.id]) });
    } else if (drag.kind === "move") {
      setDrag({ ...drag, dx: p[0] - drag.start[0], dy: p[1] - drag.start[1] });
    }
  };

  const up = () => {
    if (!drag) return;
    const d = drag;
    setDrag(null);
    if (d.kind === "draw") {
      let s = d.shape;
      if (s.type === "pen" || s.type === "brush") s = { ...s, points: simplifyStroke(s.points) };
      const tiny = (s.type === "line" || s.type === "arrow") && Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]) < 3;
      const tinyBox = (s.type === "rect" || s.type === "ellipse") && Math.abs(s.w) < 3 && Math.abs(s.h) < 3;
      if (tiny || tinyBox || doc.shapes.length >= MAX_SHAPES) return;
      onCommit([...doc.shapes, s]);
    } else if (d.kind === "erase" && d.ids.size > 0) {
      onCommit(doc.shapes.filter((s) => !d.ids.has(s.id)));
      if (selectedId && d.ids.has(selectedId)) onSelect(null);
    } else if (d.kind === "text") {
      setTextEdit({ x: d.at[0], y: d.at[1], value: "", px: Math.max(16, width * 8) * pixelsPerUnit() });
    } else if (d.kind === "move" && (Math.abs(d.dx) > 0.5 || Math.abs(d.dy) > 0.5)) {
      onCommit(doc.shapes.map((s) => (s.id === d.id ? translate(s, d.dx, d.dy) : s)));
    }
  };

  const commitText = () => {
    if (!textEdit) return;
    const text = textEdit.value.replace(/\s+$/g, "").slice(0, MAX_TEXT);
    const t = textEdit;
    setTextEdit(null);
    if (!text || doc.shapes.length >= MAX_SHAPES) return;
    onCommit([...doc.shapes, { id: newShapeId(), type: "text", color, x: t.x, y: t.y, size: Math.max(16, width * 8), text }]);
  };

  // Shapes as drawn right now: the committed ones, the one being moved, and the draft on top.
  const shown: { s: Shape; dim?: boolean }[] = doc.shapes.map((s) => {
    if (drag?.kind === "move" && drag.id === s.id) return { s: translate(s, drag.dx, drag.dy) };
    if (drag?.kind === "erase" && drag.ids.has(s.id)) return { s, dim: true };
    return { s };
  });
  const selected = selectedId ? shown.find((x) => x.s.id === selectedId)?.s : undefined;
  const sb = selected ? shapeBounds(selected) : null;
  const cursor = !editable && tool !== "hand" ? "default" : tool === "hand" ? (drag?.kind === "pan" ? "grabbing" : "grab") : tool === "move" ? "move" : tool === "text" ? "text" : "crosshair";

  return (
    <div className={styles.canvasWrap} style={{ aspectRatio: `${doc.width} / ${doc.height}` }}>
      <svg
        ref={svgRef}
        className={styles.svg}
        viewBox={`${view.vx} ${view.vy} ${vw} ${vh}`}
        style={{ cursor, touchAction: "none" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
        role="img"
        aria-label="Drawing canvas"
        data-testid="canvas"
      >
        <rect x={0} y={0} width={doc.width} height={doc.height} fill="#ffffff" />
        {shown.map(({ s, dim }) => (
          <g key={s.id} data-shape={s.type}>
            <ShapeEl s={s} imageHref={imageHref} dim={dim} />
          </g>
        ))}
        {drag?.kind === "draw" && <ShapeEl s={drag.shape} imageHref={imageHref} />}
        {sb && <rect x={sb.x - 4} y={sb.y - 4} width={sb.w + 8} height={sb.h + 8} fill="none" stroke="#0f766e" strokeWidth={2 / view.zoom} strokeDasharray={`${6 / view.zoom} ${4 / view.zoom}`} pointerEvents="none" />}
      </svg>
      {textEdit && (
        <textarea
          className={styles.textInput}
          autoFocus
          aria-label="Text on the canvas"
          style={{
            left: `${((textEdit.x - view.vx) / vw) * 100}%`,
            top: `${((textEdit.y - Math.max(16, width * 8) - view.vy) / vh) * 100}%`,
            fontSize: `${textEdit.px}px`,
            color,
            minWidth: `${(textWidth({ id: "", type: "text", color, x: 0, y: 0, size: Math.max(16, width * 8), text: "mmmmmmmm" }) / vw) * 100}%`,
          }}
          maxLength={MAX_TEXT}
          value={textEdit.value}
          onChange={(e) => setTextEdit({ ...textEdit, value: e.target.value })}
          onBlur={commitText}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              setTextEdit(null);
            } else if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              commitText();
            }
            e.stopPropagation();
          }}
        />
      )}
    </div>
  );
}

function snap45(from: Pt, to: Pt): Pt {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  return [from[0] + len * Math.cos(a), from[1] + len * Math.sin(a)];
}
